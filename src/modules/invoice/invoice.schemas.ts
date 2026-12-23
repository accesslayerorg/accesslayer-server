// src/modules/invoice/invoice.schemas.ts
import { z } from 'zod';

/**
 * Maximum number of invoices a single comparison request may reference (#947).
 */
export const MAX_COMPARABLE_INVOICES = 2;

/**
 * Server-side cache TTL for a comparison response, keyed by invoice
 * combination (#947).
 */
export const INVOICE_COMPARISON_CACHE_TTL_SECONDS = 30;

/**
 * Parses the comma-separated `ids` query parameter into a de-duplicated list
 * that preserves caller order. Returns `[]` when nothing usable was supplied.
 */
export function parseInvoiceIds(raw: string | undefined): string[] {
   if (!raw) return [];
   const seen = new Set<string>();
   const ids: string[] = [];
   for (const part of raw.split(',')) {
      const id = part.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
   }
   return ids;
}

/**
 * Query schema for `GET /invoices/compare`.
 *
 * Only validates presence/type here; the cardinality rules (`>= 1`,
 * `<= MAX_COMPARABLE_INVOICES`) are enforced in the controller so the error
 * `details` can name the offending field.
 */
export const InvoiceComparisonQuerySchema = z
   .object({
      ids: z.string({ required_error: 'ids query parameter is required' }),
   })
   .passthrough();

export type InvoiceComparisonQuery = z.infer<
   typeof InvoiceComparisonQuerySchema
>;

/** Aggregate statistics derived from a seller's invoice history. */
export const SellerStatsSchema = z.object({
   wallet: z.string(),
   invoice_count: z.number(),
   total_amount: z.string(),
   average_rate: z.string().nullable(),
});

export type SellerStats = z.infer<typeof SellerStatsSchema>;

/**
 * Comparison metrics for a single invoice. Decimal columns are stringified
 * so the payload survives JSON round-trips without precision loss.
 */
export const InvoiceMetricsSchema = z.object({
   invoice_id: z.string(),
   seller_wallet: z.string(),
   currency: z.string(),
   status: z.string(),
   amount: z.string(),
   rate: z.string().nullable(),
   maturity: z.string().nullable(),
   risk_rating: z.string().nullable(),
   funding_progress: z.string(),
   seller_stats: SellerStatsSchema,
});

export type InvoiceMetrics = z.infer<typeof InvoiceMetricsSchema>;

/**
 * Comparison payload: metrics grouped by invoice ID, in the order the IDs were
 * requested.
 */
export const InvoiceComparisonSchema = z.object({
   invoice_ids: z.array(z.string()),
   invoices: z.record(InvoiceMetricsSchema),
});

export type InvoiceComparison = z.infer<typeof InvoiceComparisonSchema>;

// ── Instalment payment schedule (#1177) ──────────────────────────

/**
 * Server-side cache TTL for both schedule endpoints. The indexer invalidates
 * the keys per invoice on every new InstalmentPaid event, so the TTL is only a
 * safety net for events the indexer has not yet observed.
 */
export const INVOICE_SCHEDULE_CACHE_TTL_SECONDS = 60;

/**
 * Cache key for an invoice's full instalment schedule. Namespaced separately
 * from the comparison cache (#947) so the indexer never invalidates the wrong
 * payload.
 */
export function invoiceScheduleCacheKey(invoiceId: string): string {
   return `invoice:schedule:${invoiceId}`;
}

/** Cache key for an invoice's next due instalment. */
export function invoiceScheduleNextCacheKey(invoiceId: string): string {
   return `invoice:schedule:${invoiceId}:next`;
}

/** Per-instalment status, derived at request time. */
export type InstalmentStatus = 'PAID' | 'OVERDUE' | 'PENDING';

/**
 * Derives an instalment's status. A paid instalment is always PAID; an unpaid
 * instalment whose `dueDate` has passed is OVERDUE, otherwise PENDING. The
 * comparison is evaluated against `now` so overdue is computed at request time
 * rather than stored.
 */
export function computeInstalmentStatus(
   paidAt: Date | null | undefined,
   dueDate: Date,
   now: Date = new Date()
): InstalmentStatus {
   if (paidAt) return 'PAID';
   return dueDate.getTime() < now.getTime() ? 'OVERDUE' : 'PENDING';
}

/** One instalment as returned by the schedule endpoints. */
export const InstalmentScheduleItemSchema = z.object({
   instalment_number: z.number(),
   amount: z.string(),
   due_date: z.string(),
   status: z.enum(['PAID', 'OVERDUE', 'PENDING']),
   paid_at: z.string().nullable(),
});

export type InstalmentScheduleItem = z.infer<
   typeof InstalmentScheduleItemSchema
>;

/** Full instalment schedule for an invoice. */
export const InvoiceScheduleSchema = z.object({
   invoice_id: z.string(),
   instalments: z.array(InstalmentScheduleItemSchema),
});

export type InvoiceSchedule = z.infer<typeof InvoiceScheduleSchema>;

