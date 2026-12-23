jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      invoice: { findUnique: jest.fn() },
      instalmentPayment: { findMany: jest.fn(), findFirst: jest.fn() },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn().mockResolvedValue(undefined),
   cacheInvalidate: jest.fn().mockResolvedValue(undefined),
}));

import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheSetJson,
   cacheInvalidate,
} from '../../utils/redis.utils';
import {
   computeInstalmentStatus,
   INVOICE_SCHEDULE_CACHE_TTL_SECONDS,
   invoiceScheduleCacheKey,
   invoiceScheduleNextCacheKey,
} from './invoice.schemas';
import {
   getInvoiceSchedule,
   getNextInstalment,
   invalidateInvoiceScheduleCache,
} from './invoice-schedule.service';
import { InvoiceNotFoundError } from './invoice.service';

const mockInvoiceFindUnique = prisma.invoice.findUnique as jest.Mock;
const mockFindMany = prisma.instalmentPayment.findMany as jest.Mock;
const mockFindFirst = prisma.instalmentPayment.findFirst as jest.Mock;
const mockCacheGetJson = cacheGetJson as jest.Mock;
const mockCacheSetJson = cacheSetJson as jest.Mock;
const mockCacheInvalidate = cacheInvalidate as jest.Mock;

const amount = (value: string) => ({ toString: () => value });

const row = (
   instalmentNumber: number,
   dueDate: string,
   paidAt: string | null = null
) => ({
   instalmentNumber,
   amount: amount('2500'),
   dueDate: new Date(dueDate),
   paidAt: paidAt ? new Date(paidAt) : null,
});

describe('computeInstalmentStatus', () => {
   const now = new Date('2026-10-18T00:00:00.000Z');

   it('returns PAID when there is a paid timestamp', () => {
      expect(
         computeInstalmentStatus(
            new Date('2026-01-01T00:00:00.000Z'),
            new Date('2026-12-31T00:00:00.000Z'),
            now
         )
      ).toBe('PAID');
   });

   it('returns OVERDUE for an unpaid instalment past its due date', () => {
      expect(
         computeInstalmentStatus(
            null,
            new Date('2026-10-17T00:00:00.000Z'),
            now
         )
      ).toBe('OVERDUE');
   });

   it('returns PENDING for an unpaid instalment still in the future', () => {
      expect(
         computeInstalmentStatus(
            null,
            new Date('2026-10-19T00:00:00.000Z'),
            now
         )
      ).toBe('PENDING');
   });
});

describe('getInvoiceSchedule', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockCacheGetJson.mockResolvedValue(null);
      mockCacheSetJson.mockResolvedValue(undefined);
      mockInvoiceFindUnique.mockResolvedValue({ id: 'inv-1' });
      mockFindMany.mockResolvedValue([]);
   });

   it('throws InvoiceNotFoundError for an unknown invoice', async () => {
      mockInvoiceFindUnique.mockResolvedValue(null);
      await expect(getInvoiceSchedule('inv-missing')).rejects.toBeInstanceOf(
         InvoiceNotFoundError
      );
      expect(mockCacheSetJson).not.toHaveBeenCalled();
   });

   it('returns instalments ordered by number, with request-time status', async () => {
      mockFindMany.mockResolvedValue([
         row(2, '2099-01-01T00:00:00.000Z'),
         row(1, '2020-01-01T00:00:00.000Z', '2020-01-02T00:00:00.000Z'),
      ]);

      const result = await getInvoiceSchedule('inv-1');

      expect(result.invoice_id).toBe('inv-1');
      expect(result.instalments).toHaveLength(2);
      expect(result.instalments[1]).toEqual({
         instalment_number: 1,
         amount: '2500',
         due_date: '2020-01-01T00:00:00.000Z',
         status: 'PAID',
         paid_at: '2020-01-02T00:00:00.000Z',
      });
      // Number 2 has no paid_at and a future due date.
      expect(result.instalments[0].status).toBe('PENDING');
      expect(result.instalments[0].paid_at).toBeNull();
   });

   it('computes OVERDUE at request time from due date vs now', async () => {
      mockFindMany.mockResolvedValue([row(1, '2020-01-01T00:00:00.000Z')]);
      const result = await getInvoiceSchedule('inv-1');
      expect(result.instalments[0].status).toBe('OVERDUE');
   });

   it('caches the schedule for the invoice', async () => {
      mockFindMany.mockResolvedValue([row(1, '2099-01-01T00:00:00.000Z')]);
      await getInvoiceSchedule('inv-1');

      expect(mockCacheSetJson).toHaveBeenCalledWith(
         invoiceScheduleCacheKey('inv-1'),
         expect.objectContaining({ invoice_id: 'inv-1' }),
         INVOICE_SCHEDULE_CACHE_TTL_SECONDS
      );
   });

   it('serves from cache without hitting the database', async () => {
      mockCacheGetJson.mockResolvedValue({
         invoice_id: 'inv-1',
         instalments: [],
      });

      const result = await getInvoiceSchedule('inv-1');

      expect(result).toEqual({ invoice_id: 'inv-1', instalments: [] });
      expect(mockInvoiceFindUnique).not.toHaveBeenCalled();
      expect(mockFindMany).not.toHaveBeenCalled();
   });
});

describe('getNextInstalment', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockCacheGetJson.mockResolvedValue(null);
      mockCacheSetJson.mockResolvedValue(undefined);
      mockInvoiceFindUnique.mockResolvedValue({ id: 'inv-1' });
      mockFindFirst.mockResolvedValue(null);
   });

   it('throws InvoiceNotFoundError for an unknown invoice', async () => {
      mockInvoiceFindUnique.mockResolvedValue(null);
      await expect(getNextInstalment('inv-missing')).rejects.toBeInstanceOf(
         InvoiceNotFoundError
      );
   });

   it('returns the earliest unpaid instalment', async () => {
      mockFindFirst.mockResolvedValue(row(3, '2099-01-01T00:00:00.000Z'));

      const result = await getNextInstalment('inv-1');

      expect(mockFindFirst).toHaveBeenCalledWith({
         where: { invoiceId: 'inv-1', paidAt: null },
         orderBy: [{ dueDate: 'asc' }, { instalmentNumber: 'asc' }],
      });
      expect(result).toEqual({
         instalment_number: 3,
         amount: '2500',
         due_date: '2099-01-01T00:00:00.000Z',
         status: 'PENDING',
         paid_at: null,
      });
   });

   it('reports an overdue next instalment as OVERDUE', async () => {
      mockFindFirst.mockResolvedValue(row(1, '2020-01-01T00:00:00.000Z'));
      const result = await getNextInstalment('inv-1');
      expect(result?.status).toBe('OVERDUE');
   });

   it('returns null when every instalment is paid', async () => {
      mockFindFirst.mockResolvedValue(null);
      await expect(getNextInstalment('inv-1')).resolves.toBeNull();
      expect(mockCacheSetJson).toHaveBeenCalledWith(
         invoiceScheduleNextCacheKey('inv-1'),
         null,
         INVOICE_SCHEDULE_CACHE_TTL_SECONDS
      );
   });

   it('serves a cached next instalment', async () => {
      mockCacheGetJson.mockResolvedValue({
         instalment_number: 2,
         amount: '1',
         due_date: '2099-01-01T00:00:00.000Z',
         status: 'PENDING',
         paid_at: null,
      });

      const result = await getNextInstalment('inv-1');
      expect(result?.instalment_number).toBe(2);
      expect(mockFindFirst).not.toHaveBeenCalled();
   });
});

describe('invalidateInvoiceScheduleCache', () => {
   it('drops both schedule cache keys for the invoice', async () => {
      await invalidateInvoiceScheduleCache('inv-1');
      expect(mockCacheInvalidate).toHaveBeenCalledWith(
         invoiceScheduleCacheKey('inv-1'),
         invoiceScheduleNextCacheKey('inv-1')
      );
   });
});
