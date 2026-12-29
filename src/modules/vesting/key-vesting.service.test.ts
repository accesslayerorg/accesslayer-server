import { prisma } from '../../utils/prisma.utils';
import {
   calculateKeyVesting,
   claimKeyVesting,
   createKeyVestingSchedule,
   DuplicateKeyVestingScheduleError,
   getKeyVestingScheduleForWallet,
   InvalidKeyVestingScheduleError,
   KeyVestingScheduleNotFoundError,
   VestingNothingToClaimError,
} from './key-vesting.service';
import type { VestingReleaseClient } from './key-vesting-release.client';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      keyVestingSchedule: {
         findUnique: jest.fn(),
         create: jest.fn(),
      },
      keyVestingClaim: {
         findMany: jest.fn(),
         create: jest.fn(),
      },
      $transaction: jest.fn(),
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn().mockResolvedValue(null),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

const scheduleFindUnique = prisma.keyVestingSchedule.findUnique as jest.Mock;
const scheduleCreate = prisma.keyVestingSchedule.create as jest.Mock;
const claimFindMany = prisma.keyVestingClaim.findMany as jest.Mock;
const transaction = prisma.$transaction as jest.Mock;

const CLIFF = new Date('2026-12-22T00:00:00.000Z');
const CLIFF_MS = CLIFF.getTime();
const WALLET = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const OTHER_WALLET = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB2X';

function fakeDecimal(value: string) {
   return { toString: () => value };
}

function scheduleRecord(overrides: Record<string, unknown> = {}) {
   return {
      id: 'schedule-1',
      keyId: 'key-1',
      wallet: WALLET,
      totalAmount: fakeDecimal('1000'),
      cliffAt: CLIFF,
      durationSeconds: 100,
      ...overrides,
   };
}

beforeEach(() => {
   jest.clearAllMocks();
});

describe('calculateKeyVesting', () => {
   const base = {
      totalAmount: 1000n,
      claimedAmount: 0n,
      cliffAt: CLIFF,
      durationSeconds: 100,
   };

   it('returns zero vested and cliff_not_reached before the cliff', () => {
      const result = calculateKeyVesting({
         ...base,
         nowMs: CLIFF_MS - 1_000,
      });
      expect(result).toEqual({
         vestedAmount: 0n,
         claimedAmount: 0n,
         claimableNow: 0n,
         cliffNotReached: true,
      });
   });

   it('returns zero vested exactly at the cliff with cliff_not_reached false', () => {
      const result = calculateKeyVesting({ ...base, nowMs: CLIFF_MS });
      expect(result).toEqual({
         vestedAmount: 0n,
         claimedAmount: 0n,
         claimableNow: 0n,
         cliffNotReached: false,
      });
   });

   it('vests linearly at intermediate timestamps', () => {
      expect(
         calculateKeyVesting({ ...base, nowMs: CLIFF_MS + 25_000 }).vestedAmount
      ).toBe(250n);
      expect(
         calculateKeyVesting({ ...base, nowMs: CLIFF_MS + 50_000 }).vestedAmount
      ).toBe(500n);
      expect(
         calculateKeyVesting({ ...base, nowMs: CLIFF_MS + 99_000 }).vestedAmount
      ).toBe(990n);
   });

   it('vests the full allocation once the duration has elapsed and never exceeds it', () => {
      expect(
         calculateKeyVesting({ ...base, nowMs: CLIFF_MS + 100_000 })
            .vestedAmount
      ).toBe(1000n);
      expect(
         calculateKeyVesting({ ...base, nowMs: CLIFF_MS + 999_000 })
            .vestedAmount
      ).toBe(1000n);
   });

   it('subtracts claimed amounts and never returns a negative claimable amount', () => {
      const partial = calculateKeyVesting({
         ...base,
         claimedAmount: 100n,
         nowMs: CLIFF_MS + 25_000,
      });
      expect(partial.claimableNow).toBe(150n);

      const overClaimed = calculateKeyVesting({
         ...base,
         claimedAmount: 500n,
         nowMs: CLIFF_MS + 25_000,
      });
      expect(overClaimed.claimableNow).toBe(0n);
   });

   it('keeps exact integer precision for amounts beyond Number.MAX_SAFE_INTEGER', () => {
      const totalAmount = 90071992547409930007n;
      const half = calculateKeyVesting({
         totalAmount,
         claimedAmount: 0n,
         cliffAt: CLIFF,
         durationSeconds: 2,
         nowMs: CLIFF_MS + 1_000,
      });
      expect(half.vestedAmount).toBe(45035996273704965003n);
   });

   it('rejects invalid schedule parameters', () => {
      expect(() =>
         calculateKeyVesting({ ...base, durationSeconds: 0, nowMs: CLIFF_MS })
      ).toThrow(InvalidKeyVestingScheduleError);
   });
});

describe('createKeyVestingSchedule', () => {
   it('creates and returns the schedule for a valid request', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      scheduleCreate.mockResolvedValue(scheduleRecord());

      const result = await createKeyVestingSchedule(
         {
            keyId: 'key-1',
            wallet: WALLET,
            totalAmount: 1000n,
            cliffAt: CLIFF,
            durationSeconds: 100,
         },
         () => CLIFF_MS + 25_000
      );

      expect(scheduleCreate).toHaveBeenCalledWith({
         data: expect.objectContaining({
            keyId: 'key-1',
            wallet: WALLET,
            cliffAt: CLIFF,
            durationSeconds: 100,
         }),
      });
      expect(result).toMatchObject({
         keyId: 'key-1',
         wallet: WALLET,
         total_amount: '1000',
         vested_amount: '250',
         claimed_amount: '0',
         claimable_now: '250',
         cliff_not_reached: false,
      });
   });

   it('rejects duplicate schedules for the same key and wallet', async () => {
      scheduleFindUnique.mockResolvedValue({ id: 'existing' });
      await expect(
         createKeyVestingSchedule({
            keyId: 'key-1',
            wallet: WALLET,
            totalAmount: 1000n,
            cliffAt: CLIFF,
            durationSeconds: 100,
         })
      ).rejects.toBeInstanceOf(DuplicateKeyVestingScheduleError);
      expect(scheduleCreate).not.toHaveBeenCalled();
   });

   it('maps a unique-constraint race to DuplicateKeyVestingScheduleError', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      scheduleCreate.mockRejectedValue(
         Object.assign(new Error('Unique'), { code: 'P2002' })
      );
      await expect(
         createKeyVestingSchedule({
            keyId: 'key-1',
            wallet: WALLET,
            totalAmount: 1000n,
            cliffAt: CLIFF,
            durationSeconds: 100,
         })
      ).rejects.toBeInstanceOf(DuplicateKeyVestingScheduleError);
   });

   it('rejects invalid amounts and durations', async () => {
      await expect(
         createKeyVestingSchedule({
            keyId: 'key-1',
            wallet: WALLET,
            totalAmount: 0n,
            cliffAt: CLIFF,
            durationSeconds: 100,
         })
      ).rejects.toBeInstanceOf(InvalidKeyVestingScheduleError);

      await expect(
         createKeyVestingSchedule({
            keyId: 'key-1',
            wallet: WALLET,
            totalAmount: 1000n,
            cliffAt: CLIFF,
            durationSeconds: -1,
         })
      ).rejects.toBeInstanceOf(InvalidKeyVestingScheduleError);
   });
});

describe('getKeyVestingScheduleForWallet', () => {
   it('aggregates claimed amounts from claim records', async () => {
      scheduleFindUnique.mockResolvedValue(
         scheduleRecord({ totalAmount: fakeDecimal('1000') })
      );
      claimFindMany.mockResolvedValue([
         { amount: fakeDecimal('100') },
         { amount: fakeDecimal('50') },
      ]);

      const result = await getKeyVestingScheduleForWallet(
         'key-1',
         WALLET,
         CLIFF_MS + 50_000
      );

      expect(claimFindMany).toHaveBeenCalledWith({
         where: { scheduleId: 'schedule-1' },
         select: { amount: true },
      });
      expect(result).toMatchObject({
         vested_amount: '500',
         claimed_amount: '150',
         claimable_now: '350',
         cliff_not_reached: false,
      });
   });

   it('keeps schedules for different wallets and keys independent', async () => {
      scheduleFindUnique
         .mockResolvedValueOnce(
            scheduleRecord({
               id: 's1',
               wallet: WALLET,
               totalAmount: fakeDecimal('1000'),
            })
         )
         .mockResolvedValueOnce(
            scheduleRecord({
               id: 's2',
               keyId: 'key-2',
               wallet: WALLET,
               totalAmount: fakeDecimal('2000'),
            })
         )
         .mockResolvedValueOnce(
            scheduleRecord({
               id: 's3',
               keyId: 'key-1',
               wallet: OTHER_WALLET,
               totalAmount: fakeDecimal('3000'),
            })
         );
      claimFindMany
         .mockResolvedValueOnce([{ amount: fakeDecimal('100') }])
         .mockResolvedValueOnce([{ amount: fakeDecimal('200') }])
         .mockResolvedValueOnce([]);

      const first = await getKeyVestingScheduleForWallet(
         'key-1',
         WALLET,
         CLIFF_MS + 50_000
      );
      const second = await getKeyVestingScheduleForWallet(
         'key-2',
         WALLET,
         CLIFF_MS + 50_000
      );
      const third = await getKeyVestingScheduleForWallet(
         'key-1',
         OTHER_WALLET,
         CLIFF_MS + 50_000
      );

      expect(first).toMatchObject({
         claimed_amount: '100',
         claimable_now: '400',
      });
      expect(second).toMatchObject({
         claimed_amount: '200',
         claimable_now: '800',
      });
      expect(third).toMatchObject({
         claimed_amount: '0',
         claimable_now: '1500',
      });
      expect(scheduleFindUnique).toHaveBeenNthCalledWith(1, {
         where: { keyId_wallet: { keyId: 'key-1', wallet: WALLET } },
      });
      expect(scheduleFindUnique).toHaveBeenNthCalledWith(2, {
         where: { keyId_wallet: { keyId: 'key-2', wallet: WALLET } },
      });
      expect(scheduleFindUnique).toHaveBeenNthCalledWith(3, {
         where: { keyId_wallet: { keyId: 'key-1', wallet: OTHER_WALLET } },
      });
   });

   it('returns cliff_not_reached with zero claimable before the cliff', async () => {
      scheduleFindUnique.mockResolvedValue(scheduleRecord());
      claimFindMany.mockResolvedValue([]);

      const result = await getKeyVestingScheduleForWallet(
         'key-1',
         WALLET,
         CLIFF_MS - 5_000
      );
      expect(result).toMatchObject({
         vested_amount: '0',
         claimed_amount: '0',
         claimable_now: '0',
         cliff_not_reached: true,
      });
   });

   it('throws when no schedule exists', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      await expect(
         getKeyVestingScheduleForWallet('key-1', WALLET, CLIFF_MS)
      ).rejects.toBeInstanceOf(KeyVestingScheduleNotFoundError);
   });
});

describe('claimKeyVesting', () => {
   type TxState = { claims: Array<{ amount: { toString(): string } }> };

   function setupTransaction(state: TxState) {
      let lock: Promise<void> = Promise.resolve();
      const tx = {
         $queryRaw: jest.fn().mockResolvedValue([{ id: 'schedule-1' }]),
         keyVestingSchedule: { findUnique: jest.fn() },
         keyVestingClaim: {
            findMany: jest.fn(async () => [...state.claims]),
            create: jest.fn(async ({ data }: any) => {
               const claim = {
                  id: `claim-${state.claims.length + 1}`,
                  amount: data.amount,
               };
               state.claims.push(claim);
               return claim;
            }),
         },
      };
      transaction.mockImplementation(
         async (callback: (client: any) => unknown) => {
            const previous = lock;
            let unlock!: () => void;
            lock = new Promise<void>(resolve => {
               unlock = resolve;
            });
            await previous;
            try {
               return await callback(tx);
            } finally {
               unlock();
            }
         }
      );
      return tx;
   }

   function releaseClient(
      impl: (input: {
         keyId: string;
         wallet: string;
         amount: bigint;
      }) => Promise<{
         txHash: string;
         ledger?: number | null;
      }> = async () => ({ txHash: 'tx-hash-1', ledger: 123 })
   ) {
      return { release: jest.fn(impl) } as unknown as VestingReleaseClient & {
         release: jest.Mock;
      };
   }

   it('submits the exact claimable amount and records the successful claim', async () => {
      const state: TxState = { claims: [] };
      const tx = setupTransaction(state);
      tx.keyVestingSchedule.findUnique.mockResolvedValue(scheduleRecord());
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const release = releaseClient();

      const result = await claimKeyVesting('key-1', WALLET, {
         now: () => CLIFF_MS + 50_000,
         release,
      });

      expect(release.release).toHaveBeenCalledWith({
         keyId: 'key-1',
         wallet: WALLET,
         amount: 500n,
      });
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.keyVestingClaim.create).toHaveBeenCalledWith({
         data: expect.objectContaining({
            scheduleId: 'schedule-1',
            keyId: 'key-1',
            wallet: WALLET,
            txHash: 'tx-hash-1',
            ledger: 123,
         }),
      });
      expect(result).toMatchObject({
         amount: '500',
         claimed_amount: '500',
         claimable_now: '0',
         tx_hash: 'tx-hash-1',
         ledger: 123,
      });
   });

   it('rejects claims before the cliff with NothingToClaim', async () => {
      const state: TxState = { claims: [] };
      const tx = setupTransaction(state);
      tx.keyVestingSchedule.findUnique.mockResolvedValue(scheduleRecord());
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const release = releaseClient();

      await expect(
         claimKeyVesting('key-1', WALLET, {
            now: () => CLIFF_MS - 1_000,
            release,
         })
      ).rejects.toBeInstanceOf(VestingNothingToClaimError);

      expect(release.release).not.toHaveBeenCalled();
      expect(tx.keyVestingClaim.create).not.toHaveBeenCalled();
   });

   it('rejects claims when everything vested has already been claimed', async () => {
      const state: TxState = { claims: [{ amount: fakeDecimal('500') }] };
      const tx = setupTransaction(state);
      tx.keyVestingSchedule.findUnique.mockResolvedValue(scheduleRecord());
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const release = releaseClient();

      await expect(
         claimKeyVesting('key-1', WALLET, {
            now: () => CLIFF_MS + 50_000,
            release,
         })
      ).rejects.toBeInstanceOf(VestingNothingToClaimError);

      expect(release.release).not.toHaveBeenCalled();
   });

   it('does not record a claim when the on-chain release fails', async () => {
      const state: TxState = { claims: [] };
      const tx = setupTransaction(state);
      tx.keyVestingSchedule.findUnique.mockResolvedValue(scheduleRecord());
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const release = releaseClient(async () => {
         throw new Error('transaction failed on-chain');
      });

      await expect(
         claimKeyVesting('key-1', WALLET, {
            now: () => CLIFF_MS + 50_000,
            release,
         })
      ).rejects.toThrow('transaction failed on-chain');

      expect(tx.keyVestingClaim.create).not.toHaveBeenCalled();
      expect(state.claims).toEqual([]);
   });

   it('serializes concurrent claims and prevents double claiming', async () => {
      const state: TxState = { claims: [] };
      const tx = setupTransaction(state);
      tx.keyVestingSchedule.findUnique.mockResolvedValue(scheduleRecord());
      scheduleFindUnique.mockResolvedValue({ id: 'schedule-1' });
      const release = releaseClient(async () => {
         await new Promise(resolve => setTimeout(resolve, 20));
         return { txHash: 'tx-hash-concurrent', ledger: 200 };
      });

      const results = await Promise.allSettled([
         claimKeyVesting('key-1', WALLET, {
            now: () => CLIFF_MS + 100_000,
            release,
         }),
         claimKeyVesting('key-1', WALLET, {
            now: () => CLIFF_MS + 100_000,
            release,
         }),
      ]);

      const fulfilled = results.filter(item => item.status === 'fulfilled');
      const rejected = results.filter(
         (item): item is PromiseRejectedResult => item.status === 'rejected'
      );
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(VestingNothingToClaimError);
      expect(release.release).toHaveBeenCalledTimes(1);
      expect(release.release).toHaveBeenCalledWith({
         keyId: 'key-1',
         wallet: WALLET,
         amount: 1000n,
      });
      expect(state.claims).toHaveLength(1);
   });

   it('throws when the schedule does not exist', async () => {
      scheduleFindUnique.mockResolvedValue(null);
      await expect(claimKeyVesting('key-1', WALLET)).rejects.toBeInstanceOf(
         KeyVestingScheduleNotFoundError
      );
      expect(transaction).not.toHaveBeenCalled();
   });
});
