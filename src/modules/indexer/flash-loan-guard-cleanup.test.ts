import { prisma } from '../../utils/prisma.utils';
import {
   clearExpiredFlashLoanViolations,
   liftWalletSuspension,
} from './flash-loan-guard-indexer.service';

jest.mock('../../config', () => ({
   envConfig: {
      FLASH_LOAN_VIOLATION_THRESHOLD: 3,
      FLASH_LOAN_VIOLATION_COOLDOWN_HOURS: 24,
      FLASH_LOAN_AUTO_SUSPEND_ENABLED: true,
      FLASH_LOAN_SUSPENSION_DURATION_HOURS: 12,
   },
}));
jest.mock('../../utils/audit.utils', () => ({
   emitAuditEvent: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../admin/audit-log.service', () => ({
   createAuditEntry: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      flashLoanViolation: {
         findMany: jest.fn(),
         updateMany: jest.fn(),
         count: jest.fn(),
         groupBy: jest.fn(),
      },
      flashLoanGuardStatus: {
         findUnique: jest.fn(),
         findMany: jest.fn(),
         update: jest.fn(),
         updateMany: jest.fn(),
      },
   },
}));

const HOUR = 60 * 60 * 1000;
const now = new Date('2026-12-20T12:00:00Z');
const cutoff = new Date(now.getTime() - 24 * HOUR);

interface Violation {
   id: string;
   walletAddress: string;
   occurredAt: Date;
   clearedAt: Date | null;
}
interface Status {
   walletAddress: string;
   violationCount: number;
   suspendedAt: Date | null;
   suspensionExpiresAt: Date | null;
   liftedAt?: Date | null;
   liftedBy?: string | null;
}

let violations: Violation[];
let statuses: Status[];
let queries: number;

const v = prisma.flashLoanViolation as unknown as Record<string, jest.Mock>;
const s = prisma.flashLoanGuardStatus as unknown as Record<string, jest.Mock>;

/** An in-memory database behind the mocked Prisma delegates; counts every query. */
function installFakeDb() {
   const counted = (fn: (...args: any[]) => unknown) =>
      jest.fn(async (...args: any[]) => {
         queries += 1;
         return fn(...args);
      });
   const active = (wallet: string | undefined, args: any) =>
      violations.filter(
         x =>
            (wallet === undefined || x.walletAddress === wallet) &&
            x.clearedAt === null &&
            x.occurredAt >= args.where.occurredAt.gte
      );
   v.findMany.mockImplementation(
      counted(async (args: any) =>
         violations
            .filter(
               x =>
                  x.clearedAt === null &&
                  x.occurredAt < args.where.occurredAt.lt
            )
            .slice(0, args.take)
            .map(x => ({ id: x.id, walletAddress: x.walletAddress }))
      )
   );
   v.updateMany.mockImplementation(
      counted(async (args: any) => {
         for (const x of violations) {
            if (args.where.id.in.includes(x.id))
               x.clearedAt = args.data.clearedAt;
         }
      })
   );
   v.count.mockImplementation(
      counted(
         async (args: any) => active(args.where.walletAddress, args).length
      )
   );
   v.groupBy.mockImplementation(
      counted(async (args: any) => {
         const wallets: string[] = args.where.walletAddress.in;
         return wallets
            .map(w => ({
               walletAddress: w,
               _count: { _all: active(w, args).length },
            }))
            .filter(row => row._count._all > 0);
      })
   );
   s.findUnique.mockImplementation(
      counted(
         async (args: any) =>
            statuses.find(x => x.walletAddress === args.where.walletAddress) ??
            null
      )
   );
   s.findMany.mockImplementation(
      counted(async (args: any) =>
         statuses.filter(x =>
            args.where.walletAddress.in.includes(x.walletAddress)
         )
      )
   );
   s.update.mockImplementation(
      counted(async (args: any) => {
         Object.assign(
            statuses.find(x => x.walletAddress === args.where.walletAddress)!,
            args.data
         );
      })
   );
   s.updateMany.mockImplementation(
      counted(async (args: any) => {
         for (const x of statuses) {
            if (args.where.walletAddress.in.includes(x.walletAddress)) {
               Object.assign(x, args.data);
            }
         }
      })
   );
}

/** The previous per-wallet implementation, kept here as the reference. */
async function previousCleanup() {
   const expired = await prisma.flashLoanViolation.findMany({
      where: { clearedAt: null, occurredAt: { lt: cutoff } },
      select: { id: true, walletAddress: true },
      take: 5000,
   });
   if (expired.length === 0)
      return { clearedCount: 0, liftedSuspensions: [] as string[] };
   await prisma.flashLoanViolation.updateMany({
      where: { id: { in: expired.map((row: any) => row.id) } },
      data: { clearedAt: now },
   });
   const lifted: string[] = [];
   for (const walletAddress of [
      ...new Set(expired.map((r: any) => r.walletAddress)),
   ] as string[]) {
      const violationCount = await prisma.flashLoanViolation.count({
         where: { walletAddress, clearedAt: null, occurredAt: { gte: cutoff } },
      });
      const status = await prisma.flashLoanGuardStatus.findUnique({
         where: { walletAddress },
         select: {
            violationCount: true,
            suspendedAt: true,
            suspensionExpiresAt: true,
         },
      });
      if (!status) continue;
      const below = violationCount < 3;
      const expiredSuspension =
         !status.suspensionExpiresAt || status.suspensionExpiresAt <= now;
      if (status.suspendedAt && below && expiredSuspension) {
         await liftWalletSuspension(walletAddress, 'system:cooldown', now);
         lifted.push(walletAddress);
         continue;
      }
      await prisma.flashLoanGuardStatus.update({
         where: { walletAddress },
         data: { violationCount },
      });
   }
   return { clearedCount: expired.length, liftedSuspensions: lifted };
}

/** Wallet w0..w(n-1): a mix of recent and expired violations and suspensions. */
function seed(wallets: number) {
   violations = [];
   statuses = [];
   for (let i = 0; i < wallets; i += 1) {
      const wallet = `w${i}`;
      const recent = i % 4; // 0..3 violations inside the cooldown
      for (let j = 0; j < 2; j += 1) {
         violations.push({
            id: `${wallet}-old-${j}`,
            walletAddress: wallet,
            occurredAt: new Date(cutoff.getTime() - (j + 1) * HOUR),
            clearedAt: null,
         });
      }
      for (let j = 0; j < recent; j += 1) {
         violations.push({
            id: `${wallet}-new-${j}`,
            walletAddress: wallet,
            occurredAt: new Date(now.getTime() - (j + 1) * HOUR),
            clearedAt: null,
         });
      }
      if (i % 7 !== 6) {
         statuses.push({
            walletAddress: wallet,
            violationCount: 9,
            suspendedAt:
               i % 2 === 0 ? new Date(now.getTime() - 30 * HOUR) : null,
            suspensionExpiresAt:
               i % 4 === 0 ? new Date(now.getTime() - HOUR) : null,
         });
      }
   }
}

const snapshot = () => ({
   statuses: statuses.map(x => ({ ...x })),
   cleared: violations
      .filter(x => x.clearedAt)
      .map(x => x.id)
      .sort(),
});

beforeEach(() => {
   jest.clearAllMocks();
   queries = 0;
   installFakeDb();
});

describe('clearExpiredFlashLoanViolations', () => {
   it('matches the previous per-wallet behavior', async () => {
      seed(40);
      const expected = await previousCleanup();
      const afterOld = snapshot();

      seed(40);
      const result = await clearExpiredFlashLoanViolations(now);
      const afterNew = snapshot();

      expect(result.clearedCount).toBe(expected.clearedCount);
      expect([...result.liftedSuspensions].sort()).toEqual(
         [...expected.liftedSuspensions].sort()
      );
      expect(afterNew.cleared).toEqual(afterOld.cleared);
      expect(afterNew.statuses).toEqual(afterOld.statuses);
      expect(result.liftedSuspensions.length).toBeGreaterThan(0);
   });

   it('keeps wallets that still have violations suspended and updates their count', async () => {
      violations = [
         {
            id: 'a-old',
            walletAddress: 'a',
            occurredAt: new Date(cutoff.getTime() - HOUR),
            clearedAt: null,
         },
         ...[1, 2, 3].map(n => ({
            id: `a-new-${n}`,
            walletAddress: 'a',
            occurredAt: new Date(now.getTime() - n * HOUR),
            clearedAt: null,
         })),
      ];
      statuses = [
         {
            walletAddress: 'a',
            violationCount: 4,
            suspendedAt: new Date(now.getTime() - 30 * HOUR),
            suspensionExpiresAt: null,
         },
      ];
      const result = await clearExpiredFlashLoanViolations(now);
      expect(result.liftedSuspensions).toEqual([]);
      expect(statuses[0].violationCount).toBe(3);
      expect(statuses[0].suspendedAt).not.toBeNull();
   });

   it('runs the same number of queries for 10 wallets and for 500', async () => {
      seed(10);
      await clearExpiredFlashLoanViolations(now);
      const small = queries;

      queries = 0;
      seed(500);
      await clearExpiredFlashLoanViolations(now);
      const large = queries;

      // Only the number of distinct counts can add queries, never the wallet count.
      expect(large).toBeLessThanOrEqual(small + 4);
      expect(large).toBeLessThan(25);
   });

   it('is bounded: chunks wallet lists and processes at most the batch size', async () => {
      seed(2500);
      await clearExpiredFlashLoanViolations(now);
      const groupCalls = v.groupBy.mock.calls.length;
      expect(groupCalls).toBe(3); // 2500 wallets in chunks of 1000
      for (const call of v.groupBy.mock.calls) {
         expect(call[0].where.walletAddress.in.length).toBeLessThanOrEqual(
            1000
         );
      }
      expect(v.findMany.mock.calls[0][0].take).toBe(5000);
   });

   it('is idempotent: a second pass changes nothing', async () => {
      seed(40);
      await clearExpiredFlashLoanViolations(now);
      const afterFirst = snapshot();
      const second = await clearExpiredFlashLoanViolations(now);
      expect(second).toEqual({
         cutoff,
         clearedCount: 0,
         liftedSuspensions: [],
      });
      expect(snapshot()).toEqual(afterFirst);
   });

   it('ignores wallets without a status row', async () => {
      violations = [
         {
            id: 'x-old',
            walletAddress: 'x',
            occurredAt: new Date(cutoff.getTime() - HOUR),
            clearedAt: null,
         },
      ];
      statuses = [];
      const result = await clearExpiredFlashLoanViolations(now);
      expect(result.clearedCount).toBe(1);
      expect(s.updateMany).not.toHaveBeenCalled();
   });
});
