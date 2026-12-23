// src/modules/indexer/invoice-instalment-indexer.service.ts
//
// Indexes InstalmentPaid contract events into the `instalment_payments`
// table (#1177).
//
// Guarantees (the "no gaps" acceptance criterion):
// - One row per (invoiceId, instalmentNumber). The InstalmentPaid event both
//   defines the instalment (amount, dueDate) and records its payment (paidAt,
//   txHash, ledger), so the upsert is idempotent: replays, overlapping
//   ingestion windows and crash-recovery re-delivery all converge on the same
//   row rather than creating duplicates or dropping the event.
// - Nothing is silently dropped. A well-formed event is always persisted; a
//   malformed event is written to the indexer DLQ so it is visible and
//   replayable.
// - Failures propagate. Any database error rethrows so the pipeline
//   dispatcher (`processIndexerEvents`) does NOT advance the ledger cursor
//   past the batch, and the batch is redelivered.
//
// `invoiceId` is intentionally not a foreign key: an event can arrive before
// the invoice has been indexed, and a FK would reject it.
//
// After every event the invoice's cached schedule responses are invalidated so
// the endpoints reflect the payment immediately instead of waiting out the
// 60s TTL.
//
// Cursor advancement belongs to the dispatcher, not this service.

import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import {
   processIndexerChainEvents,
   IndexerChainEvent,
} from '../../utils/indexer-event-processor.utils';
import { moveToDLQ } from '../../utils/indexer-dlq.utils';
import { invalidateInvoiceScheduleCache } from '../invoice/invoice-schedule.service';

/** Event discriminators. Both spellings are accepted, as for TWAPUpdated. */
export const INSTALMENT_PAID_EVENT_TYPES: ReadonlySet<string> = new Set([
   'INSTALMENT_PAID',
   'InstalmentPaid',
]);

export const INSTALMENT_INDEXER_DLQ_JOB_TYPE = 'INSTALMENT_PAID';

/**
 * Decoded InstalmentPaid event as delivered by the external indexing worker.
 * `amount` may arrive as a string/number/bigint. `dueDate` (and optional
 * `paidAt`) may be an ISO string, epoch milliseconds, or epoch seconds.
 */
export interface InstalmentPaidEvent extends IndexerChainEvent {
   invoiceId: string;
   instalmentNumber: number | string;
   amount: string | number | bigint;
   dueDate: string | number;
   paidAt?: string | number | null;
}

export function isInstalmentPaidEvent(
   event: IndexerChainEvent
): event is InstalmentPaidEvent {
   return INSTALMENT_PAID_EVENT_TYPES.has(event.eventType);
}

export interface ParsedInstalmentPayment {
   invoiceId: string;
   instalmentNumber: number;
   amount: string;
   dueDate: Date;
   paidAt: Date;
   ledger: number;
   txHash: string;
   eventIndex: number;
}

export type InstalmentParseResult =
   | { ok: true; value: ParsedInstalmentPayment }
   | { ok: false; reason: string };

/** ISO strings, epoch milliseconds and epoch seconds are all accepted. */
function parseDate(value: unknown): Date | null {
   if (value === undefined || value === null || value === '') return null;
   let date: Date;
   if (typeof value === 'number') {
      // Values below 1e12 are epoch seconds (Soroban timestamps); above, ms.
      date = new Date(value < 1e12 ? value * 1000 : value);
   } else if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      const n = Number(value.trim());
      date = new Date(n < 1e12 ? n * 1000 : n);
   } else {
      date = new Date(String(value));
   }
   return Number.isNaN(date.getTime()) ? null : date;
}

/** Non-negative decimal as a string, so no precision is lost. */
function parseAmount(value: unknown): string | null {
   if (typeof value === 'bigint') {
      return value >= 0n ? value.toString() : null;
   }
   if (typeof value === 'number') {
      return Number.isFinite(value) && value >= 0 ? String(value) : null;
   }
   if (typeof value === 'string') {
      const trimmed = value.trim();
      return /^\d+(\.\d+)?$/.test(trimmed) ? trimmed : null;
   }
   return null;
}

/** Pure validation of a raw event into a typed, persistable instalment. */
export function parseInstalmentPaidEvent(
   event: IndexerChainEvent
): InstalmentParseResult {
   const raw = event as Record<string, unknown>;

   if (typeof raw.invoiceId !== 'string' || raw.invoiceId.trim() === '') {
      return { ok: false, reason: 'missing or invalid invoiceId' };
   }

   const instalmentNumber = Number(raw.instalmentNumber);
   if (
      raw.instalmentNumber === undefined ||
      raw.instalmentNumber === null ||
      raw.instalmentNumber === '' ||
      !Number.isInteger(instalmentNumber) ||
      instalmentNumber < 1
   ) {
      return { ok: false, reason: 'missing or invalid instalmentNumber' };
   }

   const amount = parseAmount(raw.amount);
   if (amount === null) {
      return { ok: false, reason: 'missing or invalid amount' };
   }

   const dueDateRaw = raw.dueDate ?? raw.due_date;
   const dueDate = parseDate(dueDateRaw);
   if (dueDate === null) {
      return { ok: false, reason: 'missing or invalid dueDate' };
   }

   // paidAt is optional; when the contract omits it we fall back to "now",
   // which still marks the instalment paid (its status is what matters).
   let paidAt = parseDate(raw.paidAt);
   if (raw.paidAt !== undefined && raw.paidAt !== null && paidAt === null) {
      return { ok: false, reason: 'invalid paidAt' };
   }
   paidAt = paidAt ?? new Date();

   const ledger = Number(raw.ledger);
   if (
      raw.ledger === undefined ||
      raw.ledger === null ||
      !Number.isInteger(ledger) ||
      ledger < 0
   ) {
      return { ok: false, reason: 'missing or invalid ledger' };
   }

   const eventIndex = Number(event.eventIndex);
   if (
      typeof event.txHash !== 'string' ||
      event.txHash === '' ||
      !Number.isInteger(eventIndex) ||
      eventIndex < 0
   ) {
      return { ok: false, reason: 'missing or invalid txHash/eventIndex' };
   }

   return {
      ok: true,
      value: {
         invoiceId: raw.invoiceId.trim(),
         instalmentNumber,
         amount,
         dueDate,
         paidAt,
         ledger,
         txHash: event.txHash,
         eventIndex,
      },
   };
}

/**
 * Processes one InstalmentPaid event.
 *
 * Returns `true` when the event was persisted, `false` when it was rejected
 * as malformed (and sent to the DLQ). Database errors are rethrown on purpose;
 * see the header comment.
 */
export async function processInstalmentPaidEvent(
   event: IndexerChainEvent
): Promise<boolean> {
   const eventId = `${event.txHash}:${event.eventIndex}`;
   const parsed = parseInstalmentPaidEvent(event);

   if (!parsed.ok) {
      logger.warn(
         {
            type: 'instalment_event_rejected',
            eventId,
            reason: parsed.reason,
         },
         'Malformed InstalmentPaid event moved to DLQ'
      );
      // If the DLQ write itself fails this throws, which blocks cursor
      // advancement; a rejected event must never vanish without a record.
      await moveToDLQ({
         jobType: INSTALMENT_INDEXER_DLQ_JOB_TYPE,
         payload: JSON.parse(
            JSON.stringify(event, (_k, v) =>
               typeof v === 'bigint' ? v.toString() : v
            )
         ),
         retryCount: 0,
         failureReason: parsed.reason,
      });
      return false;
   }

   const payment = parsed.value;

   await prisma.instalmentPayment.upsert({
      where: {
         invoiceId_instalmentNumber: {
            invoiceId: payment.invoiceId,
            instalmentNumber: payment.instalmentNumber,
         },
      },
      create: {
         invoiceId: payment.invoiceId,
         instalmentNumber: payment.instalmentNumber,
         amount: payment.amount,
         dueDate: payment.dueDate,
         paidAt: payment.paidAt,
         txHash: payment.txHash,
         ledger: payment.ledger,
         eventIndex: payment.eventIndex,
      },
      update: {
         amount: payment.amount,
         dueDate: payment.dueDate,
         paidAt: payment.paidAt,
         txHash: payment.txHash,
         ledger: payment.ledger,
         eventIndex: payment.eventIndex,
      },
   });

   // Invalidate only after the row is durable so a reader that repopulates the
   // cache immediately afterwards sees the new state.
   await invalidateInvoiceScheduleCache(payment.invoiceId);

   logger.info(
      {
         type: 'instalment_payment_indexed',
         eventId,
         invoice_id: payment.invoiceId,
         instalment_number: payment.instalmentNumber,
         ledger: payment.ledger,
      },
      'Instalment payment indexed'
   );
   return true;
}

/**
 * Processes a batch of InstalmentPaid events. Non-instalment events are
 * ignored. Does not advance the ledger cursor; the pipeline dispatcher does
 * that once per batch, and only after this function resolves.
 */
export async function processInstalmentPaidEvents(
   events: IndexerChainEvent[]
): Promise<void> {
   await processIndexerChainEvents(events, async event => {
      if (!isInstalmentPaidEvent(event)) {
         return;
      }
      await processInstalmentPaidEvent(event);
   });
}
