// src/modules/invoice/invoice-schedule.service.ts
//
// Read side of the invoice instalment schedule endpoints (#1177):
//   - GET /invoices/:invoiceId/schedule
//   - GET /invoices/:invoiceId/schedule/next
//
// Serves the instalment_payments rows the indexer writes from InstalmentPaid
// contract events, fronted by a 60s cache that the indexer invalidates per
// invoice on every new event. Overdue status is derived here, at request time,
// rather than being persisted, so a stale row can never report the wrong status.

import { prisma } from '../../utils/prisma.utils';
import {
   cacheGetJson,
   cacheInvalidate,
   cacheSetJson,
} from '../../utils/redis.utils';
import {
   computeInstalmentStatus,
   INVOICE_SCHEDULE_CACHE_TTL_SECONDS,
   invoiceScheduleCacheKey,
   invoiceScheduleNextCacheKey,
   type InvoiceSchedule,
   type InstalmentScheduleItem,
} from './invoice.schemas';
import { InvoiceNotFoundError } from './invoice.service';

interface InstalmentRow {
   instalmentNumber: number;
   amount: { toString(): string };
   dueDate: Date;
   paidAt: Date | null;
}

function toScheduleItem(
   row: InstalmentRow,
   now: Date
): InstalmentScheduleItem {
   return {
      instalment_number: row.instalmentNumber,
      amount: row.amount.toString(),
      due_date: row.dueDate.toISOString(),
      status: computeInstalmentStatus(row.paidAt, row.dueDate, now),
      paid_at: row.paidAt ? row.paidAt.toISOString() : null,
   };
}

/**
 * Drops the cached schedule and next-instalment payloads for an invoice.
 * Called by the indexer after an InstalmentPaid event is indexed.
 */
export async function invalidateInvoiceScheduleCache(
   invoiceId: string
): Promise<void> {
   await cacheInvalidate(
      invoiceScheduleCacheKey(invoiceId),
      invoiceScheduleNextCacheKey(invoiceId)
   );
}

/**
 * Returns every instalment for an invoice ordered by instalment number, each
 * with its status computed at request time. Throws {@link InvoiceNotFoundError}
 * when the invoice does not exist.
 */
export async function getInvoiceSchedule(
   invoiceId: string
): Promise<InvoiceSchedule> {
   const cacheKey = invoiceScheduleCacheKey(invoiceId);
   const cached = await cacheGetJson<InvoiceSchedule>(cacheKey);
   if (cached) {
      return cached;
   }

   const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: { id: true },
   });
   if (!invoice) {
      throw new InvoiceNotFoundError([invoiceId]);
   }

   const rows = await prisma.instalmentPayment.findMany({
      where: { invoiceId },
      orderBy: [{ instalmentNumber: 'asc' }],
   });

   const now = new Date();
   const schedule: InvoiceSchedule = {
      invoice_id: invoiceId,
      instalments: rows.map(row => toScheduleItem(row, now)),
   };

   await cacheSetJson(cacheKey, schedule, INVOICE_SCHEDULE_CACHE_TTL_SECONDS);
   return schedule;
}

/**
 * Returns the next instalment due for an invoice — the earliest unpaid
 * instalment by due date. Its status is PENDING or OVERDUE; a paid instalment
 * is never returned. Returns `null` when every instalment is paid (or none is
 * scheduled). Throws {@link InvoiceNotFoundError} when the invoice itself does
 * not exist.
 */
export async function getNextInstalment(
   invoiceId: string
): Promise<InstalmentScheduleItem | null> {
   const cacheKey = invoiceScheduleNextCacheKey(invoiceId);
   const cached = await cacheGetJson<InstalmentScheduleItem>(cacheKey);
   if (cached) {
      return cached;
   }

   const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: { id: true },
   });
   if (!invoice) {
      throw new InvoiceNotFoundError([invoiceId]);
   }

   const row = await prisma.instalmentPayment.findFirst({
      where: { invoiceId, paidAt: null },
      orderBy: [{ dueDate: 'asc' }, { instalmentNumber: 'asc' }],
   });

   const result = row ? toScheduleItem(row, new Date()) : null;
   await cacheSetJson(
      cacheKey,
      result,
      INVOICE_SCHEDULE_CACHE_TTL_SECONDS
   );
   return result;
}
