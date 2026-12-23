jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      instalmentPayment: { upsert: jest.fn() },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../utils/indexer-dlq.utils', () => ({
   moveToDLQ: jest.fn().mockResolvedValue({}),
}));

jest.mock('../../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
      isLevelEnabled: jest.fn().mockReturnValue(false),
   },
}));

jest.mock('../invoice/invoice-schedule.service', () => ({
   invalidateInvoiceScheduleCache: jest.fn().mockResolvedValue(undefined),
}));

import {
   parseInstalmentPaidEvent,
   processInstalmentPaidEvent,
   processInstalmentPaidEvents,
   INSTALMENT_INDEXER_DLQ_JOB_TYPE,
} from './invoice-instalment-indexer.service';
import { prisma } from '../../utils/prisma.utils';
import { invalidateInvoiceScheduleCache } from '../invoice/invoice-schedule.service';
import { moveToDLQ } from '../../utils/indexer-dlq.utils';
import { IndexerChainEvent } from '../../utils/indexer-event-processor.utils';

const mockUpsert = (prisma as any).instalmentPayment.upsert as jest.Mock;
const mockInvalidate = invalidateInvoiceScheduleCache as jest.Mock;
const mockDlq = moveToDLQ as jest.Mock;

function instalmentEvent(
   overrides: Record<string, unknown> = {}
): IndexerChainEvent {
   return {
      txHash: 'tx-1',
      eventIndex: 0,
      eventType: 'INSTALMENT_PAID',
      ledger: 1000,
      invoiceId: 'inv-1',
      instalmentNumber: 1,
      amount: '2500',
      dueDate: '2026-10-18T10:00:00.000Z',
      paidAt: '2026-10-18T10:05:00.000Z',
      ...overrides,
   };
}

describe('parseInstalmentPaidEvent', () => {
   it('parses a well-formed event', () => {
      const result = parseInstalmentPaidEvent(instalmentEvent());
      expect(result).toEqual({
         ok: true,
         value: {
            invoiceId: 'inv-1',
            instalmentNumber: 1,
            amount: '2500',
            dueDate: new Date('2026-10-18T10:00:00.000Z'),
            paidAt: new Date('2026-10-18T10:05:00.000Z'),
            ledger: 1000,
            txHash: 'tx-1',
            eventIndex: 0,
         },
      });
   });

   it('accepts bigint, number and decimal-string amounts without precision loss', () => {
      const big = parseInstalmentPaidEvent(
         instalmentEvent({ amount: 9007199254740993n })
      );
      const fromString = parseInstalmentPaidEvent(
         instalmentEvent({ amount: '9007199254740993' })
      );
      const decimal = parseInstalmentPaidEvent(
         instalmentEvent({ amount: '12.5' })
      );
      const fromNumber = parseInstalmentPaidEvent(
         instalmentEvent({ amount: 42 })
      );
      expect(big.ok && big.value.amount).toBe('9007199254740993');
      expect(fromString.ok && fromString.value.amount).toBe('9007199254740993');
      expect(decimal.ok && decimal.value.amount).toBe('12.5');
      expect(fromNumber.ok && fromNumber.value.amount).toBe('42');
   });

   it('reads dueDate/paidAt as ISO, epoch seconds or epoch milliseconds', () => {
      const iso = '2026-10-18T10:00:00.000Z';
      const ms = Date.parse(iso);
      for (const value of [iso, ms, ms / 1000, String(ms / 1000)]) {
         const result = parseInstalmentPaidEvent(
            instalmentEvent({ dueDate: value, paidAt: value })
         );
         expect(result.ok && result.value.dueDate.toISOString()).toBe(iso);
         expect(result.ok && result.value.paidAt.toISOString()).toBe(iso);
      }
   });

   it('accepts a snake_case due_date alias', () => {
      const result = parseInstalmentPaidEvent(
         instalmentEvent({
            dueDate: undefined,
            due_date: '2026-10-18T10:00:00.000Z',
         })
      );
      expect(result.ok && result.value.dueDate.toISOString()).toBe(
         '2026-10-18T10:00:00.000Z'
      );
   });

   it('falls back to the current time when paidAt is absent', () => {
      const before = Date.now();
      const result = parseInstalmentPaidEvent(
         instalmentEvent({ paidAt: undefined })
      );
      expect(result.ok).toBe(true);
      expect(result.ok && result.value.paidAt.getTime()).toBeGreaterThanOrEqual(
         before
      );
   });

   it.each([
      ['missing invoiceId', { invoiceId: undefined }],
      ['empty invoiceId', { invoiceId: '  ' }],
      ['zero instalmentNumber', { instalmentNumber: 0 }],
      ['negative instalmentNumber', { instalmentNumber: -2 }],
      ['fractional instalmentNumber', { instalmentNumber: 1.5 }],
      ['missing instalmentNumber', { instalmentNumber: undefined }],
      ['negative amount', { amount: '-1' }],
      ['fractional-exponent amount', { amount: '1e3' }],
      ['non-numeric amount', { amount: 'abc' }],
      ['missing amount', { amount: undefined }],
      ['bad dueDate', { dueDate: 'not-a-date' }],
      ['missing dueDate', { dueDate: undefined, due_date: undefined }],
      ['bad paidAt', { paidAt: 'not-a-date' }],
      ['missing ledger', { ledger: undefined }],
   ])('rejects %s', (_label, overrides) => {
      expect(parseInstalmentPaidEvent(instalmentEvent(overrides)).ok).toBe(
         false
      );
   });
});

describe('processInstalmentPaidEvent', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockUpsert.mockResolvedValue({});
      mockInvalidate.mockResolvedValue(undefined);
   });

   it('upserts one row keyed on the schedule identity', async () => {
      await expect(processInstalmentPaidEvent(instalmentEvent())).resolves.toBe(
         true
      );

      expect(mockUpsert).toHaveBeenCalledTimes(1);
      expect(mockUpsert).toHaveBeenCalledWith({
         where: {
            invoiceId_instalmentNumber: {
               invoiceId: 'inv-1',
               instalmentNumber: 1,
            },
         },
         create: {
            invoiceId: 'inv-1',
            instalmentNumber: 1,
            amount: '2500',
            dueDate: new Date('2026-10-18T10:00:00.000Z'),
            paidAt: new Date('2026-10-18T10:05:00.000Z'),
            txHash: 'tx-1',
            ledger: 1000,
            eventIndex: 0,
         },
         update: {
            amount: '2500',
            dueDate: new Date('2026-10-18T10:00:00.000Z'),
            paidAt: new Date('2026-10-18T10:05:00.000Z'),
            txHash: 'tx-1',
            ledger: 1000,
            eventIndex: 0,
         },
      });
   });

   it('invalidates the invoice schedule cache after the write', async () => {
      const order: string[] = [];
      mockUpsert.mockImplementation(async () => {
         order.push('upsert');
      });
      mockInvalidate.mockImplementation(async () => {
         order.push('invalidate');
      });

      await processInstalmentPaidEvent(instalmentEvent());
      expect(order).toEqual(['upsert', 'invalidate']);
      expect(mockInvalidate).toHaveBeenCalledWith('inv-1');
   });

   it('rethrows database errors so the cursor cannot advance', async () => {
      mockUpsert.mockRejectedValue(new Error('connection lost'));

      await expect(
         processInstalmentPaidEvent(instalmentEvent())
      ).rejects.toThrow('connection lost');
      expect(mockInvalidate).not.toHaveBeenCalled();
   });

   it('sends malformed events to the DLQ instead of dropping them silently', async () => {
      await expect(
         processInstalmentPaidEvent(instalmentEvent({ instalmentNumber: 0 }))
      ).resolves.toBe(false);

      expect(mockUpsert).not.toHaveBeenCalled();
      expect(mockInvalidate).not.toHaveBeenCalled();
      expect(mockDlq).toHaveBeenCalledTimes(1);
      const arg = mockDlq.mock.calls[0][0];
      expect(arg.jobType).toBe(INSTALMENT_INDEXER_DLQ_JOB_TYPE);
      expect(arg.failureReason).toMatch(/instalmentNumber/);
   });

   it('fails the batch if the DLQ write itself fails', async () => {
      mockDlq.mockRejectedValueOnce(new Error('dlq down'));
      await expect(
         processInstalmentPaidEvent(instalmentEvent({ ledger: undefined }))
      ).rejects.toThrow('dlq down');
   });
});

describe('processInstalmentPaidEvents (batch)', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockUpsert.mockResolvedValue({});
      mockInvalidate.mockResolvedValue(undefined);
   });

   it('processes both event-type spellings and ignores other types', async () => {
      await processInstalmentPaidEvents([
         instalmentEvent({ txHash: 'a', eventType: 'INSTALMENT_PAID' }),
         instalmentEvent({ txHash: 'b', eventType: 'InstalmentPaid' }),
         instalmentEvent({ txHash: 'c', eventType: 'KEY_BOUGHT' }),
      ]);
      expect(mockUpsert).toHaveBeenCalledTimes(2);
   });

   it('collapses an event delivered twice in one batch', async () => {
      await processInstalmentPaidEvents([instalmentEvent(), instalmentEvent()]);
      expect(mockUpsert).toHaveBeenCalledTimes(1);
   });

   it('stores distinct instalments of the same invoice', async () => {
      await processInstalmentPaidEvents([
         instalmentEvent({ txHash: 'a', instalmentNumber: 1 }),
         instalmentEvent({ txHash: 'b', instalmentNumber: 2 }),
         instalmentEvent({ txHash: 'c', instalmentNumber: 3 }),
      ]);
      expect(mockUpsert).toHaveBeenCalledTimes(3);
   });
});
