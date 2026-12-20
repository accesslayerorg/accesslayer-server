import { Prisma } from '@prisma/client';
import { envConfig } from '../../config';
import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { emitAuditEvent } from '../../utils/audit.utils';
import { createAuditEntry } from '../admin/audit-log.service';
import {
   assertWalletNotSuspended,
   clearExpiredFlashLoanViolations,
   evaluateViolationThreshold,
   FLASH_LOAN_GUARD_EVENT_TYPE,
   getActiveWalletSuspension,
   isWalletSuspended,
   liftWalletSuspension,
   processFlashLoanGuardEvents,
   WalletSuspendedError,
} from './flash-loan-guard-indexer.service';

jest.mock('../../config', () => ({
   envConfig: {
      FLASH_LOAN_VIOLATION_THRESHOLD: 3,
      FLASH_LOAN_VIOLATION_COOLDOWN_HOURS: 24,
      FLASH_LOAN_AUTO_SUSPEND_ENABLED: true,
      FLASH_LOAN_SUSPENSION_DURATION_HOURS: 12,
   },
}));
jest.mock('../../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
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
         create: jest.fn(),
         count: jest.fn(),
         findMany: jest.fn(),
         updateMany: jest.fn(),
         groupBy: jest.fn(),
      },
      flashLoanGuardStatus: {
         findUnique: jest.fn(),
         findMany: jest.fn(),
         upsert: jest.fn(),
         update: jest.fn(),
         updateMany: jest.fn(),
      },
   },
}));

const violation = prisma.flashLoanViolation as unknown as Record<
   string,
   jest.Mock
>;
const guardStatus = prisma.flashLoanGuardStatus as unknown as Record<
   string,
   jest.Mock
>;
const config = envConfig as unknown as Record<string, unknown>;

const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-12-20T12:00:00Z');
const WALLET = 'GWALLET';

function event(overrides: Record<string, unknown> = {}) {
   return {
      eventType: FLASH_LOAN_GUARD_EVENT_TYPE,
      walletAddress: WALLET,
      keyId: 'key-1',
      ledger: 100,
      txHash: 'tx-1',
      eventIndex: 0,
      occurredAt: '2026-12-20T11:00:00Z',
      ...overrides,
   };
}

function duplicateError() {
   return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
   });
}

beforeEach(() => {
   jest.clearAllMocks();
   jest.useFakeTimers().setSystemTime(NOW);
   config.FLASH_LOAN_VIOLATION_THRESHOLD = 3;
   config.FLASH_LOAN_VIOLATION_COOLDOWN_HOURS = 24;
   config.FLASH_LOAN_AUTO_SUSPEND_ENABLED = true;
   config.FLASH_LOAN_SUSPENSION_DURATION_HOURS = 12;
   violation.create.mockResolvedValue({});
   violation.count.mockResolvedValue(0);
   guardStatus.findUnique.mockResolvedValue(null);
   guardStatus.upsert.mockImplementation(async args => ({
      suspendedAt: args.create?.suspendedAt ?? null,
      suspensionExpiresAt: args.create?.suspensionExpiresAt ?? null,
      autoSuspended: args.create?.autoSuspended ?? false,
   }));
});

afterEach(() => jest.useRealTimers());

describe('processFlashLoanGuardEvents', () => {
   it('records a violation from an event and evaluates the wallet', async () => {
      await processFlashLoanGuardEvents([event() as never]);
      expect(violation.create).toHaveBeenCalledWith({
         data: {
            walletAddress: WALLET,
            keyId: 'key-1',
            ledger: 100,
            txHash: 'tx-1',
            eventIndex: 0,
            occurredAt: new Date('2026-12-20T11:00:00Z'),
         },
      });
      expect(violation.count).toHaveBeenCalledTimes(1);
   });

   it('ignores other event types', async () => {
      await processFlashLoanGuardEvents([
         event({ eventType: 'OTHER' }) as never,
      ]);
      expect(violation.create).not.toHaveBeenCalled();
   });

   it.each(['walletAddress', 'ledger', 'txHash', 'eventIndex'])(
      'skips an event missing %s with a warning',
      async field => {
         await processFlashLoanGuardEvents([
            event({ [field]: undefined }) as never,
         ]);
         expect(violation.create).not.toHaveBeenCalled();
         expect(logger.warn).toHaveBeenCalledWith(
            expect.objectContaining({ missingField: field }),
            expect.any(String)
         );
      }
   );

   it('does not double count a replayed event', async () => {
      violation.create
         .mockResolvedValueOnce({})
         .mockRejectedValueOnce(duplicateError());
      await processFlashLoanGuardEvents([event() as never]);
      await processFlashLoanGuardEvents([event() as never]);
      expect(violation.create).toHaveBeenCalledTimes(2);
      // Only the first, inserted event triggers an evaluation.
      expect(violation.count).toHaveBeenCalledTimes(1);
   });

   it('deduplicates a repeated event inside one batch', async () => {
      await processFlashLoanGuardEvents([event() as never, event() as never]);
      expect(violation.create).toHaveBeenCalledTimes(1);
   });

   it('counts out-of-order events by their own timestamps', async () => {
      await processFlashLoanGuardEvents([
         event({
            txHash: 'tx-b',
            ledger: 200,
            occurredAt: '2026-12-20T11:30:00Z',
         }) as never,
         event({
            txHash: 'tx-a',
            ledger: 100,
            occurredAt: '2026-12-20T09:00:00Z',
         }) as never,
      ]);
      expect(violation.create).toHaveBeenCalledTimes(2);
      const occurred = violation.create.mock.calls.map(c =>
         c[0].data.occurredAt.toISOString()
      );
      expect(occurred).toEqual([
         '2026-12-20T11:30:00.000Z',
         '2026-12-20T09:00:00.000Z',
      ]);
   });

   it('falls back to the current time for a missing or invalid timestamp', async () => {
      await processFlashLoanGuardEvents([
         event({ occurredAt: undefined }) as never,
      ]);
      await processFlashLoanGuardEvents([
         event({ txHash: 'tx-2', occurredAt: 'not a date' }) as never,
      ]);
      for (const call of violation.create.mock.calls) {
         expect(call[0].data.occurredAt).toEqual(NOW);
      }
   });

   it('propagates a database failure other than a duplicate', async () => {
      violation.create.mockRejectedValue(new Error('db down'));
      await expect(
         processFlashLoanGuardEvents([event() as never])
      ).rejects.toThrow('db down');
   });
});

describe('evaluateViolationThreshold', () => {
   it('does nothing below the threshold for an unknown wallet', async () => {
      violation.count.mockResolvedValue(2);
      const result = await evaluateViolationThreshold(WALLET, NOW);
      expect(result).toEqual({
         walletAddress: WALLET,
         violationCount: 2,
         threshold: 3,
         alerted: false,
         suspended: false,
      });
      expect(guardStatus.upsert).not.toHaveBeenCalled();
   });

   it('alerts and suspends exactly at the threshold', async () => {
      violation.count.mockResolvedValue(3);
      const result = await evaluateViolationThreshold(WALLET, NOW);
      expect(result.alerted).toBe(true);
      expect(result.suspended).toBe(true);
      const created = guardStatus.upsert.mock.calls[0][0].create;
      expect(created).toMatchObject({
         violationCount: 3,
         alertCount: 1,
         lastAlertedViolationCount: 3,
         autoSuspended: true,
      });
      expect(created.suspensionExpiresAt).toEqual(
         new Date(NOW.getTime() + 12 * HOUR)
      );
      expect(emitAuditEvent).toHaveBeenCalledTimes(2); // alert and suspension
      expect(createAuditEntry).toHaveBeenCalledTimes(2);
   });

   it('counts only uncleared violations inside the cooldown window', async () => {
      await evaluateViolationThreshold(WALLET, NOW);
      expect(violation.count).toHaveBeenCalledWith({
         where: {
            walletAddress: WALLET,
            clearedAt: null,
            occurredAt: { gte: new Date(NOW.getTime() - 24 * HOUR) },
         },
      });
   });

   it('alerts once per new violation count, not on every evaluation', async () => {
      violation.count.mockResolvedValue(3);
      guardStatus.findUnique.mockResolvedValue({
         lastAlertedViolationCount: 3,
         suspendedAt: NOW,
         suspensionExpiresAt: new Date(NOW.getTime() + HOUR),
      });
      const same = await evaluateViolationThreshold(WALLET, NOW);
      expect(same.alerted).toBe(false);

      violation.count.mockResolvedValue(4);
      const more = await evaluateViolationThreshold(WALLET, NOW);
      expect(more.alerted).toBe(true);
   });

   it('does not suspend when auto-suspend is disabled', async () => {
      config.FLASH_LOAN_AUTO_SUSPEND_ENABLED = false;
      violation.count.mockResolvedValue(5);
      guardStatus.upsert.mockResolvedValue({
         suspendedAt: null,
         suspensionExpiresAt: null,
         autoSuspended: false,
      });
      const result = await evaluateViolationThreshold(WALLET, NOW);
      expect(result).toMatchObject({ alerted: true, suspended: false });
   });

   it('creates an indefinite suspension when the duration is zero', async () => {
      config.FLASH_LOAN_SUSPENSION_DURATION_HOURS = 0;
      violation.count.mockResolvedValue(3);
      await evaluateViolationThreshold(WALLET, NOW);
      expect(
         guardStatus.upsert.mock.calls[0][0].create.suspensionExpiresAt
      ).toBeNull();
   });

   it('keeps an active suspension window instead of extending it', async () => {
      const expires = new Date(NOW.getTime() + 2 * HOUR);
      violation.count.mockResolvedValue(4);
      guardStatus.findUnique.mockResolvedValue({
         lastAlertedViolationCount: 3,
         suspendedAt: new Date(NOW.getTime() - HOUR),
         suspensionExpiresAt: expires,
      });
      await evaluateViolationThreshold(WALLET, NOW);
      const update = guardStatus.upsert.mock.calls[0][0].update;
      expect(update.suspensionExpiresAt).toEqual(expires);
      expect(update).not.toHaveProperty('suspendedAt');
   });
});

describe('suspension queries', () => {
   it('treats a wallet without a status as not suspended', async () => {
      await expect(getActiveWalletSuspension(WALLET, NOW)).resolves.toBeNull();
      await expect(isWalletSuspended(WALLET, NOW)).resolves.toBe(false);
   });

   it('is active before the expiry, inactive at and after it', async () => {
      const expires = new Date(NOW.getTime() + HOUR);
      guardStatus.findUnique.mockResolvedValue({
         suspendedAt: NOW,
         suspensionExpiresAt: expires,
      });
      await expect(isWalletSuspended(WALLET, NOW)).resolves.toBe(true);
      await expect(
         isWalletSuspended(WALLET, new Date(expires.getTime() - 1))
      ).resolves.toBe(true);
      await expect(isWalletSuspended(WALLET, expires)).resolves.toBe(false);
      await expect(
         isWalletSuspended(WALLET, new Date(expires.getTime() + 1))
      ).resolves.toBe(false);
   });

   it('is active indefinitely when there is no expiry', async () => {
      guardStatus.findUnique.mockResolvedValue({
         suspendedAt: NOW,
         suspensionExpiresAt: null,
      });
      await expect(
         isWalletSuspended(WALLET, new Date('2030-01-01'))
      ).resolves.toBe(true);
   });

   it('is not active when no suspension was ever set', async () => {
      guardStatus.findUnique.mockResolvedValue({
         suspendedAt: null,
         suspensionExpiresAt: null,
      });
      await expect(isWalletSuspended(WALLET, NOW)).resolves.toBe(false);
   });
});

describe('assertWalletNotSuspended', () => {
   it('passes for a wallet that is not suspended', async () => {
      await expect(
         assertWalletNotSuspended(WALLET, NOW)
      ).resolves.toBeUndefined();
   });

   it('throws a WalletSuspendedError that names the end of the suspension', async () => {
      const expires = new Date(NOW.getTime() + HOUR);
      guardStatus.findUnique.mockResolvedValue({
         suspendedAt: NOW,
         suspensionExpiresAt: expires,
      });
      const error = await assertWalletNotSuspended(WALLET, NOW).catch(e => e);
      expect(error).toBeInstanceOf(WalletSuspendedError);
      expect(error.walletAddress).toBe(WALLET);
      expect(error.message).toContain(expires.toISOString());
   });

   it('describes an indefinite suspension', async () => {
      guardStatus.findUnique.mockResolvedValue({
         suspendedAt: NOW,
         suspensionExpiresAt: null,
      });
      await expect(assertWalletNotSuspended(WALLET, NOW)).rejects.toThrow(
         'until the violation history clears'
      );
   });
});

describe('liftWalletSuspension', () => {
   it('clears the suspension fields and writes both audit records', async () => {
      await liftWalletSuspension(WALLET, 'admin-1', NOW);
      expect(guardStatus.update).toHaveBeenCalledWith({
         where: { walletAddress: WALLET },
         data: {
            autoSuspended: false,
            suspendedAt: null,
            suspensionExpiresAt: null,
            liftedAt: NOW,
            liftedBy: 'admin-1',
         },
      });
      expect(emitAuditEvent).toHaveBeenCalledWith(
         expect.objectContaining({
            action: 'flash_loan_wallet_suspension_lifted',
            actor: 'admin-1',
         })
      );
      expect(createAuditEntry).toHaveBeenCalledWith(
         expect.objectContaining({
            actionType: 'flash_loan_wallet_suspension_lifted',
         })
      );
   });
});

describe('clearExpiredFlashLoanViolations', () => {
   it('clears nothing and stops early when no violation is past the cooldown', async () => {
      violation.findMany.mockResolvedValue([]);
      const result = await clearExpiredFlashLoanViolations(NOW);
      expect(result).toEqual({
         cutoff: new Date(NOW.getTime() - 24 * HOUR),
         clearedCount: 0,
         liftedSuspensions: [],
      });
      expect(violation.updateMany).not.toHaveBeenCalled();
   });

   it('selects violations strictly older than the cutoff', async () => {
      violation.findMany.mockResolvedValue([]);
      await clearExpiredFlashLoanViolations(NOW);
      expect(violation.findMany.mock.calls[0][0].where).toEqual({
         clearedAt: null,
         occurredAt: { lt: new Date(NOW.getTime() - 24 * HOUR) },
      });
   });

   it('lifts a suspension once the wallet is below the threshold and the window passed, and keeps others', async () => {
      violation.findMany.mockResolvedValue([
         { id: 'a1', walletAddress: 'A' },
         { id: 'b1', walletAddress: 'B' },
      ]);
      violation.groupBy.mockResolvedValue([
         { walletAddress: 'B', _count: { _all: 3 } },
      ]);
      guardStatus.findMany.mockResolvedValue([
         {
            walletAddress: 'A',
            violationCount: 5,
            suspendedAt: new Date(NOW.getTime() - 20 * HOUR),
            suspensionExpiresAt: new Date(NOW.getTime() - HOUR),
         },
         {
            walletAddress: 'B',
            violationCount: 5,
            suspendedAt: new Date(NOW.getTime() - 20 * HOUR),
            suspensionExpiresAt: null,
         },
      ]);
      const result = await clearExpiredFlashLoanViolations(NOW);
      expect(result.clearedCount).toBe(2);
      expect(result.liftedSuspensions).toEqual(['A']);
      // B stays suspended with its refreshed count of 3.
      expect(guardStatus.updateMany).toHaveBeenCalledWith({
         where: { walletAddress: { in: ['B'] } },
         data: { violationCount: 3 },
      });
   });

   it('does not lift a suspension whose window has not passed', async () => {
      violation.findMany.mockResolvedValue([{ id: 'a1', walletAddress: 'A' }]);
      violation.groupBy.mockResolvedValue([]);
      guardStatus.findMany.mockResolvedValue([
         {
            walletAddress: 'A',
            violationCount: 5,
            suspendedAt: new Date(NOW.getTime() - HOUR),
            suspensionExpiresAt: new Date(NOW.getTime() + HOUR),
         },
      ]);
      const result = await clearExpiredFlashLoanViolations(NOW);
      expect(result.liftedSuspensions).toEqual([]);
      expect(guardStatus.updateMany).toHaveBeenCalledWith({
         where: { walletAddress: { in: ['A'] } },
         data: { violationCount: 0 },
      });
   });

   it('propagates a database failure during cleanup', async () => {
      violation.findMany.mockRejectedValue(new Error('db down'));
      await expect(clearExpiredFlashLoanViolations(NOW)).rejects.toThrow(
         'db down'
      );
   });
});
