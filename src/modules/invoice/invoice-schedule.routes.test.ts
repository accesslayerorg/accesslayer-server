import express, { Express } from 'express';
import supertest from 'supertest';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      invoice: { findUnique: jest.fn() },
      instalmentPayment: { findMany: jest.fn(), findFirst: jest.fn() },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn(),
   cacheInvalidate: jest.fn(),
}));

jest.mock('./invoice.service', () => {
   const actual = jest.requireActual('./invoice.service');
   return { ...actual, getInvoiceComparison: jest.fn() };
});

jest.mock('./invoice-schedule.service', () => ({
   getInvoiceSchedule: jest.fn(),
   getNextInstalment: jest.fn(),
}));

import {
   getInvoiceSchedule,
   getNextInstalment,
} from './invoice-schedule.service';
import { InvoiceNotFoundError } from './invoice.service';
import invoiceRouter from './invoice.routes';

const mockGetSchedule = getInvoiceSchedule as jest.Mock;
const mockGetNext = getNextInstalment as jest.Mock;

const sampleItem = () => ({
   instalment_number: 1,
   amount: '2500',
   due_date: '2020-01-01T00:00:00.000Z',
   status: 'OVERDUE',
   paid_at: null,
});

describe('Invoice schedule routes', () => {
   let app: Express;

   beforeAll(() => {
      app = express();
      app.use(express.json());
      app.use('/invoices', invoiceRouter);
   });

   beforeEach(() => {
      jest.clearAllMocks();
   });

   describe('GET /invoices/:invoiceId/schedule', () => {
      it('returns the schedule with a 60 second cache header', async () => {
         mockGetSchedule.mockResolvedValue({
            invoice_id: 'inv-1',
            instalments: [sampleItem()],
         });

         const res = await supertest(app).get('/invoices/inv-1/schedule');

         expect(res.status).toBe(200);
         expect(res.body.success).toBe(true);
         expect(res.body.data.invoice_id).toBe('inv-1');
         expect(res.body.data.instalments[0]).toEqual(sampleItem());
         expect(res.headers['cache-control']).toBe('public, max-age=60');
         expect(mockGetSchedule).toHaveBeenCalledWith('inv-1');
      });

      it('returns an empty schedule when the invoice has no instalments', async () => {
         mockGetSchedule.mockResolvedValue({
            invoice_id: 'inv-1',
            instalments: [],
         });

         const res = await supertest(app).get('/invoices/inv-1/schedule');
         expect(res.status).toBe(200);
         expect(res.body.data.instalments).toEqual([]);
      });

      it('returns 404 when the invoice does not exist', async () => {
         mockGetSchedule.mockRejectedValue(new InvoiceNotFoundError(['inv-x']));

         const res = await supertest(app).get('/invoices/inv-x/schedule');
         expect(res.status).toBe(404);
         expect(res.body.error.code).toBe('NOT_FOUND');
      });
   });

   describe('GET /invoices/:invoiceId/schedule/next', () => {
      it('returns the next unpaid instalment', async () => {
         mockGetNext.mockResolvedValue(sampleItem());

         const res = await supertest(app).get('/invoices/inv-1/schedule/next');

         expect(res.status).toBe(200);
         expect(res.body.data).toEqual(sampleItem());
         expect(res.headers['cache-control']).toBe('public, max-age=60');
         expect(mockGetNext).toHaveBeenCalledWith('inv-1');
      });

      it('returns 404 when no instalment remains', async () => {
         mockGetNext.mockResolvedValue(null);

         const res = await supertest(app).get('/invoices/inv-1/schedule/next');
         expect(res.status).toBe(404);
         expect(res.body.error.code).toBe('NOT_FOUND');
      });

      it('returns 404 when the invoice does not exist', async () => {
         mockGetNext.mockRejectedValue(new InvoiceNotFoundError(['inv-x']));

         const res = await supertest(app).get('/invoices/inv-x/schedule/next');
         expect(res.status).toBe(404);
      });
   });
});
