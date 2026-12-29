// src/modules/vesting/key-vesting.service.ts
// Timestamp-based key vesting schedules and claims (#1535).
//
// Amounts are exact integers (BigInt in memory, Decimal(38, 0) in Postgres).
// Vesting is linear from `cliff_at` over `duration_seconds`:
//   before cliff_at            -> 0
//   at/after cliff_at          -> floor(total * elapsed / duration), capped
//                                 at total once the duration has elapsed
// claimable_now = max(vested_amount - claimed_amount, 0)

import { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma.utils';
import { invalidateKeyVestingCache } from './vesting.service';
import {
   getDefaultVestingReleaseClient,
   VestingReleaseFailedError,
   VestingReleaseUnavailableError,
   type VestingReleaseClient,
} from './key-vesting-release.client';

export class KeyVestingScheduleNotFoundError extends Error {
   constructor(keyId: string, wallet: string) {
      super(`Vesting schedule not found for key ${keyId} and wallet ${wallet}`);
      this.name = 'KeyVestingScheduleNotFoundError';
   }
}

export class DuplicateKeyVestingScheduleError extends Error {
   constructor(keyId: string, wallet: string) {
      super(
         `A vesting schedule already exists for wallet ${wallet} on key ${keyId}`
      );
      this.name = 'DuplicateKeyVestingScheduleError';
   }
}

export class InvalidKeyVestingScheduleError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'InvalidKeyVestingScheduleError';
   }
}

export class VestingNothingToClaimError extends Error {
   constructor() {
      super('NothingToClaim');
      this.name = 'VestingNothingToClaimError';
   }
}

export interface KeyVestingScheduleRecord {
   id: string;
   keyId: string;
   wallet: string;
   totalAmount: { toString(): string };
   cliffAt: Date;
   durationSeconds: number;
}

export interface KeyVestingScheduleView {
   keyId: string;
   wallet: string;
   total_amount: string;
   cliff_at: string;
   duration_seconds: number;
   vested_amount: string;
   claimed_amount: string;
   claimable_now: string;
   cliff_not_reached: boolean;
}

export interface KeyVestingClaimResult {
   keyId: string;
   wallet: string;
   amount: string;
   claimed_amount: string;
   claimable_now: string;
   tx_hash: string;
   ledger: number | null;
   claim_id: string;
}

export interface VestingCalculation {
   vestedAmount: bigint;
   claimedAmount: bigint;
   claimableNow: bigint;
   cliffNotReached: boolean;
}

export interface ClaimKeyVestingDeps {
   now?: () => number;
   release?: VestingReleaseClient;
}

/** Parses an exact integer amount stored as Prisma.Decimal. */
export function decimalToInteger(value: { toString(): string }): bigint {
   const text = value.toString().trim();
   if (!/^\d+$/.test(text)) {
      throw new InvalidKeyVestingScheduleError(
         `Invalid vesting amount: ${text}`
      );
   }
   return BigInt(text);
}

/**
 * Pure linear vesting calculation. `nowMs` is milliseconds since epoch.
 */
export function calculateKeyVesting(params: {
   totalAmount: bigint;
   claimedAmount: bigint;
   cliffAt: Date;
   durationSeconds: number;
   nowMs: number;
}): VestingCalculation {
   const { totalAmount, claimedAmount, cliffAt, durationSeconds, nowMs } =
      params;

   if (totalAmount < 0n) {
      throw new InvalidKeyVestingScheduleError(
         'Vesting total_amount must not be negative'
      );
   }
   if (claimedAmount < 0n) {
      throw new InvalidKeyVestingScheduleError(
         'Vesting claimed_amount must not be negative'
      );
   }
   if (
      !Number.isInteger(durationSeconds) ||
      durationSeconds <= 0 ||
      durationSeconds > 10 * 365 * 24 * 60 * 60
   ) {
      throw new InvalidKeyVestingScheduleError(
         'Vesting duration_seconds is invalid'
      );
   }
   if (Number.isNaN(cliffAt.getTime())) {
      throw new InvalidKeyVestingScheduleError('Vesting cliff_at is invalid');
   }

   const cliffMs = cliffAt.getTime();
   if (nowMs < cliffMs) {
      return {
         vestedAmount: 0n,
         claimedAmount,
         claimableNow: 0n,
         cliffNotReached: true,
      };
   }

   const elapsedSeconds = BigInt(Math.floor((nowMs - cliffMs) / 1000));
   const duration = BigInt(durationSeconds);
   let vestedAmount: bigint;
   if (elapsedSeconds >= duration) {
      vestedAmount = totalAmount;
   } else {
      vestedAmount = (totalAmount * elapsedSeconds) / duration;
   }
   if (vestedAmount > totalAmount) vestedAmount = totalAmount;

   const claimableNow =
      vestedAmount > claimedAmount ? vestedAmount - claimedAmount : 0n;

   return {
      vestedAmount,
      claimedAmount,
      claimableNow,
      cliffNotReached: false,
   };
}

function buildView(
   schedule: KeyVestingScheduleRecord,
   claimedAmount: bigint,
   nowMs: number
): KeyVestingScheduleView {
   const totalAmount = decimalToInteger(schedule.totalAmount);
   const calculation = calculateKeyVesting({
      totalAmount,
      claimedAmount,
      cliffAt: schedule.cliffAt,
      durationSeconds: schedule.durationSeconds,
      nowMs,
   });

   return {
      keyId: schedule.keyId,
      wallet: schedule.wallet,
      total_amount: totalAmount.toString(),
      cliff_at: schedule.cliffAt.toISOString(),
      duration_seconds: schedule.durationSeconds,
      vested_amount: calculation.vestedAmount.toString(),
      claimed_amount: calculation.claimedAmount.toString(),
      claimable_now: calculation.claimableNow.toString(),
      cliff_not_reached: calculation.cliffNotReached,
   };
}

function sumClaimAmounts(
   claims: Array<{ amount: { toString(): string } }>
): bigint {
   return claims.reduce(
      (total, claim) => total + decimalToInteger(claim.amount),
      0n
   );
}

export interface CreateKeyVestingInput {
   keyId: string;
   wallet: string;
   totalAmount: bigint;
   cliffAt: Date;
   durationSeconds: number;
}

export async function createKeyVestingSchedule(
   input: CreateKeyVestingInput,
   now: () => number = Date.now
): Promise<KeyVestingScheduleView> {
   if (input.totalAmount <= 0n) {
      throw new InvalidKeyVestingScheduleError(
         'total_amount must be greater than 0'
      );
   }
   if (input.totalAmount > 10n ** 38n - 1n) {
      throw new InvalidKeyVestingScheduleError(
         'total_amount exceeds the supported precision'
      );
   }
   if (
      !Number.isInteger(input.durationSeconds) ||
      input.durationSeconds <= 0 ||
      input.durationSeconds > 10 * 365 * 24 * 60 * 60
   ) {
      throw new InvalidKeyVestingScheduleError(
         'duration_seconds must be a positive integer within the supported range'
      );
   }
   if (Number.isNaN(input.cliffAt.getTime())) {
      throw new InvalidKeyVestingScheduleError('cliff_at must be a valid date');
   }

   const existing = await prisma.keyVestingSchedule.findUnique({
      where: { keyId_wallet: { keyId: input.keyId, wallet: input.wallet } },
      select: { id: true },
   });
   if (existing) {
      throw new DuplicateKeyVestingScheduleError(input.keyId, input.wallet);
   }

   try {
      const schedule = await prisma.keyVestingSchedule.create({
         data: {
            keyId: input.keyId,
            wallet: input.wallet,
            totalAmount: new Prisma.Decimal(input.totalAmount.toString()),
            cliffAt: input.cliffAt,
            durationSeconds: input.durationSeconds,
         },
      });
      await invalidateKeyVestingCache(input.keyId, input.wallet);
      return buildView(schedule, 0n, now());
   } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2002') {
         throw new DuplicateKeyVestingScheduleError(input.keyId, input.wallet);
      }
      throw error;
   }
}

export async function getKeyVestingScheduleForWallet(
   keyId: string,
   wallet: string,
   nowMs: number = Date.now()
): Promise<KeyVestingScheduleView> {
   const schedule = await prisma.keyVestingSchedule.findUnique({
      where: { keyId_wallet: { keyId, wallet } },
   });
   if (!schedule) {
      throw new KeyVestingScheduleNotFoundError(keyId, wallet);
   }

   // pagination-exempt: every claim row for the schedule must be summed to compute the exact claimed total
   const claims = await prisma.keyVestingClaim.findMany({
      where: { scheduleId: schedule.id },
      select: { amount: true },
   });

   return buildView(schedule, sumClaimAmounts(claims), nowMs);
}

export async function claimKeyVesting(
   keyId: string,
   wallet: string,
   deps: ClaimKeyVestingDeps = {}
): Promise<KeyVestingClaimResult> {
   const nowMs = (deps.now ?? Date.now)();
   const release = deps.release ?? getDefaultVestingReleaseClient();

   const existing = await prisma.keyVestingSchedule.findUnique({
      where: { keyId_wallet: { keyId, wallet } },
      select: { id: true },
   });
   if (!existing) {
      throw new KeyVestingScheduleNotFoundError(keyId, wallet);
   }

   return prisma.$transaction(async tx => {
      // Row-level lock serializes concurrent claims for the same schedule.
      // The claim row is only written after the on-chain release confirms,
      // so a failed transaction leaves nothing recorded.
      await tx.$queryRaw`SELECT "id" FROM "key_vesting_schedules" WHERE "id" = ${existing.id} FOR UPDATE`;

      const schedule = await tx.keyVestingSchedule.findUnique({
         where: { keyId_wallet: { keyId, wallet } },
      });
      if (!schedule) {
         throw new KeyVestingScheduleNotFoundError(keyId, wallet);
      }

      // pagination-exempt: every claim row for the schedule must be summed to prevent over-claims
      const claims = await tx.keyVestingClaim.findMany({
         where: { scheduleId: schedule.id },
         select: { amount: true },
      });
      const claimedBefore = sumClaimAmounts(claims);
      const before = buildView(schedule, claimedBefore, nowMs);

      if (before.claimable_now === '0') {
         throw new VestingNothingToClaimError();
      }

      const claimable = BigInt(before.claimable_now);
      let releaseResult;
      try {
         releaseResult = await release.release({
            keyId,
            wallet,
            amount: claimable,
         });
      } catch (error) {
         if (
            error instanceof VestingReleaseUnavailableError ||
            error instanceof VestingReleaseFailedError
         ) {
            throw error;
         }
         throw new VestingReleaseFailedError(
            error instanceof Error ? error.message : 'Vesting release failed'
         );
      }

      const claim = await tx.keyVestingClaim.create({
         data: {
            scheduleId: schedule.id,
            keyId,
            wallet,
            amount: new Prisma.Decimal(claimable.toString()),
            txHash: releaseResult.txHash,
            ledger: releaseResult.ledger ?? null,
         },
      });

      const claimedAfter = claimedBefore + claimable;
      const after = buildView(schedule, claimedAfter, nowMs);
      await invalidateKeyVestingCache(keyId, wallet);

      return {
         keyId,
         wallet,
         amount: claimable.toString(),
         claimed_amount: claimedAfter.toString(),
         claimable_now: after.claimable_now,
         tx_hash: releaseResult.txHash,
         ledger: releaseResult.ledger ?? null,
         claim_id: claim.id,
      };
   });
}
