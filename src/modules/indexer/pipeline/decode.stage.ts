import { dedupeChainEvents } from '../../../utils/indexer-dedupe.utils';
import { logger } from '../../../utils/logger.utils';
import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import type { DecodeStageResult } from './types';

/**
 * Validates the minimal envelope required to route a chain event.
 *
 * Note: domain-specific field validation remains inside each domain handler
 * so malformed payloads for one domain do not reject unrelated events.
 */
function validateEventEnvelope(event: IndexerChainEvent): string | null {
   if (
      !event ||
      typeof event !== 'object' ||
      typeof event.eventType !== 'string' ||
      event.eventType.length === 0
   ) {
      return 'missing or invalid eventType';
   }
   if (typeof event.txHash !== 'string' || event.txHash.length === 0) {
      return 'missing or invalid txHash';
   }
   if (
      typeof event.eventIndex !== 'number' ||
      !Number.isInteger(event.eventIndex) ||
      event.eventIndex < 0
   ) {
      return 'missing or invalid eventIndex';
   }
   return null;
}

/**
 * Decode stage: deduplicates incoming events by `(txHash, eventIndex)` and
 * validates the minimal routing envelope while preserving chain order.
 */
export function decodeEventBatch(
   rawEvents: IndexerChainEvent[]
): DecodeStageResult {
   const uniqueEvents = dedupeChainEvents(rawEvents);
   const duplicateCount = rawEvents.length - uniqueEvents.length;

   const events: IndexerChainEvent[] = [];
   const invalidEvents: DecodeStageResult['invalidEvents'] = [];

   for (const event of uniqueEvents) {
      const reason = validateEventEnvelope(event);
      if (reason !== null) {
         invalidEvents.push({ event, reason });
         logger.warn(
            {
               type: 'indexer_invalid_event',
               eventType: event?.eventType,
               txHash: event?.txHash,
               eventIndex: event?.eventIndex,
               reason,
            },
            'Skipping chain event with invalid envelope'
         );
         continue;
      }
      events.push(event);
   }

   return {
      events,
      rawCount: rawEvents.length,
      duplicateCount,
      invalidEvents,
   };
}
