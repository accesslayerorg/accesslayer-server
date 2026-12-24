// src/modules/admin/admin-controls.service.ts
// Data access and business logic for admin vesting, supply cap, pause
// proposals, and circuit breaker thresholds (#1421).
//
// Complexity: all operations are O(1) indexed DB reads/writes plus O(1) audit log.

import { Prisma } from '@prisma/client';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { invalidateKeyVestingCache } from '../vesting/vesting.service';
import { createAuditEntry } from './audit-log.service';

export class AdminControlNotFoundError extends Error {
   constructor(public readonly entity: string) {
      super(`${entity} not found`);
      this.name = 'AdminControlNotFoundError';
   }
}

export class AdminControlConflictError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'AdminControlConflictError';
   }
}

export class AdminControlForbiddenError extends Error {
   constructor(message: string) {
      super(message);
      this.name = 'AdminControlForbiddenError';
   }
}

export async function createVestingSchedule(
   input: {
      keyId: string;
      beneficiary: string;
      totalKeys: number;
      startLedger: number | string;
   },
   actorWallet: string
) {
   const vestingPeriodSeconds = 90 * 24 * 60 * 60; // 90 days
   const endLedger =
      Number(input.startLedger) + Math.floor(vestingPeriodSeconds / 5);
   const vestingEndsAt = new Date(Date.now() + vestingPeriodSeconds * 1000);

   const schedule = await prisma.vestingSchedule.create({
      data: {
         keyId: String(input.keyId),
         wallet: String(input.beneficiary),
         totalKeys: new Prisma.Decimal(input.totalKeys),
         startLedger: Number(input.startLedger),
         endLedger,
         claimedKeys: new Prisma.Decimal(0),
      },
   });

   await invalidateKeyVestingCache(
      String(input.keyId),
      String(input.beneficiary)
   );

   await createAuditEntry({
      actorWallet,
      actionType: 'VESTING_SCHEDULE_CREATED',
      targetId: String(input.keyId),
      payload: {
         keyId: String(input.keyId),
         beneficiary: String(input.beneficiary),
         totalKeys: input.totalKeys,
         startLedger: Number(input.startLedger),
         endLedger,
      },
   });

   return {
      ...schedule,
      totalKeys: Number(schedule.totalKeys),
      claimedKeys: Number(schedule.claimedKeys),
      vestingEndsAt: vestingEndsAt.toISOString(),
   };
}

export async function setKeySupplyCap(
   keyId: string,
   cap: number,
   actorWallet: string
) {
   const creator = await prisma.creatorProfile.findUnique({
      where: { id: keyId },
      select: { id: true, supplyCap: true, circulatingSupply: true },
   });

   if (!creator) {
      throw new AdminControlNotFoundError('Key');
   }

   const circulating = Number(creator.circulatingSupply);
   if (cap < circulating) {
      throw new AdminControlConflictError(
         `Cap cannot be lower than current circulating supply (${circulating})`
      );
   }

   const updated = await prisma.creatorProfile.update({
      where: { id: keyId },
      data: { supplyCap: cap },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'SUPPLY_CAP_SET',
      targetId: keyId,
      payload: {
         keyId,
         previousCap: creator.supplyCap,
         newCap: cap,
         circulatingSupply: circulating,
         remainingMintable: cap - circulating,
      },
   });

   await prisma.activity.create({
      data: {
         type: 'SUPPLY_CAP_SET',
         actor: actorWallet,
         creatorId: keyId,
         payload: {
            keyId,
            previousCap: creator.supplyCap,
            newCap: cap,
            circulatingSupply: circulating,
            remainingMintable: cap - circulating,
         },
      },
   });

   return {
      supplyCap: updated.supplyCap,
      remainingMintable: cap - circulating,
   };
}

export async function proposeKeyPause(keyId: string, proposerWallet: string) {
   const creator = await prisma.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
   });

   if (!creator) {
      throw new AdminControlNotFoundError('Key');
   }

   const proposalId = `pause-${creator.id}-${Date.now()}`;

   const proposal = await prisma.pauseProposal.create({
      data: {
         proposalId,
         keyId: creator.id,
         proposerWallet,
         status: 'pending',
      },
   });

   await createAuditEntry({
      actorWallet: proposerWallet,
      actionType: 'TRADING_PAUSE_PROPOSED',
      targetId: creator.id,
      payload: {
         proposalId,
         keyId: creator.id,
         notification: 'pause_proposal_created',
      },
   });

   await prisma.activity.create({
      data: {
         type: 'TRADING_PAUSE_PROPOSED',
         actor: proposerWallet,
         creatorId: creator.id,
         payload: {
            proposalId,
            keyId: creator.id,
            notification: 'pause_proposal_created',
         },
      },
   });

   return {
      proposalId: proposal.proposalId,
      keyId: creator.id,
      proposerWallet,
      status: 'pending',
      notification: 'pause_proposal_created',
   };
}

export async function approveKeyPause(keyId: string, approverWallet: string) {
   const creator = await prisma.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
   });

   if (!creator) {
      throw new AdminControlNotFoundError('Key');
   }

   const proposal = await prisma.pauseProposal.findFirst({
      where: { keyId: creator.id, status: 'pending' },
      orderBy: { createdAt: 'desc' },
   });

   if (!proposal) {
      throw new AdminControlNotFoundError('Pending pause proposal');
   }

   if (
      proposal.proposerWallet.toLowerCase() === approverWallet.toLowerCase()
   ) {
      throw new AdminControlForbiddenError(
         'Cannot approve your own pause proposal. Multi-sig requires two distinct admins.'
      );
   }

   await prisma.pauseProposal.update({
      where: { id: proposal.id },
      data: {
         status: 'executed',
         approverWallet,
         executedAt: new Date(),
      },
   });

   await prisma.creatorProfile.update({
      where: { id: creator.id },
      data: { tradingPaused: true },
   });

   await createAuditEntry({
      actorWallet: approverWallet,
      actionType: 'TRADING_PAUSE_APPROVED',
      targetId: creator.id,
      payload: {
         proposalId: proposal.proposalId,
         keyId: creator.id,
         notification: 'trading_paused',
      },
   });

   await prisma.activity.create({
      data: {
         type: 'TRADING_PAUSE_APPROVED',
         actor: approverWallet,
         creatorId: creator.id,
         payload: {
            proposalId: proposal.proposalId,
            keyId: creator.id,
            notification: 'trading_paused',
         },
      },
   });

   return {
      proposalId: proposal.proposalId,
      keyId: creator.id,
      status: 'executed',
      isTradingPaused: true,
      notification: 'trading_paused',
   };
}

export async function updateKeyCircuitBreaker(
   keyId: string,
   thresholdBps: number,
   actorWallet: string
) {
   const creator = await prisma.creatorProfile.findFirst({
      where: { OR: [{ id: keyId }, { handle: keyId }] },
   });

   if (!creator) {
      throw new AdminControlNotFoundError('Key');
   }

   const oldThresholdBps = creator.circuitBreakerThreshold ?? 3000;

   logger.info(
      {
         operation: 'set_circuit_breaker_threshold',
         keyId: creator.id,
         oldThresholdBps,
         newThresholdBps: thresholdBps,
      },
      'Submitting set_circuit_breaker_threshold contract call'
   );

   const updated = await prisma.creatorProfile.update({
      where: { id: creator.id },
      data: { circuitBreakerThreshold: thresholdBps },
   });

   await createAuditEntry({
      actorWallet,
      actionType: 'CIRCUIT_BREAKER_THRESHOLD_UPDATED',
      targetId: creator.id,
      payload: {
         keyId: creator.id,
         oldThresholdBps,
         newThresholdBps: thresholdBps,
      },
   });

   await prisma.activity.create({
      data: {
         type: 'CIRCUIT_BREAKER_THRESHOLD_UPDATED',
         actor: actorWallet,
         creatorId: creator.id,
         payload: {
            keyId: creator.id,
            previousThresholdBps: oldThresholdBps,
            newThresholdBps: thresholdBps,
         },
      },
   });

   return {
      keyId: creator.id,
      circuitBreakerThreshold: updated.circuitBreakerThreshold,
      previousThresholdBps: oldThresholdBps,
   };
}
