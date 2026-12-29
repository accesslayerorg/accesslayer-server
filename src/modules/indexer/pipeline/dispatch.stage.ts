import { logger } from '../../../utils/logger.utils';
import {
   getChainEventId,
   type IndexerChainEvent,
} from '../../../utils/indexer-event-processor.utils';
import type { DispatchStageResult, IndexerHandlerRegistry } from './types';

/** Maximum number of unknown event IDs included in a single warn log. */
const MAX_LOGGED_UNKNOWN_IDS = 10;

/**
 * Dispatch stage: routes a batch of decoded events through every handler
 * registered in `registry` in deterministic `(order, registrationIndex)` order.
 *
 * - An event may be matched by multiple handlers (for example `KEY_BOUGHT`
 *   matches both fee-schedule locking and the trade event processor).
 * - If any handler throws, the error propagates immediately so the checkpoint
 *   stage does not advance the ledger cursor.
 * - Any event matched by zero handlers is counted and logged as an unknown
 *   event (without failing the batch or blocking cursor progress).
 */
export async function dispatchEventBatch(
   events: IndexerChainEvent[],
   registry: IndexerHandlerRegistry
): Promise<DispatchStageResult> {
   const handlers = registry.getHandlers();
   const matchedEvents = new Set<IndexerChainEvent>();
   const dispatchedHandlers: string[] = [];

   for (const handler of handlers) {
      const matched = await handler.select(events);
      if (matched.length === 0) {
         continue;
      }

      for (const event of matched) {
         matchedEvents.add(event);
      }

      await handler.handle(matched);
      dispatchedHandlers.push(handler.id);
   }

   const unknownEvents = events.filter(event => !matchedEvents.has(event));
   const unknownByType: Record<string, number> = {};
   for (const event of unknownEvents) {
      unknownByType[event.eventType] =
         (unknownByType[event.eventType] ?? 0) + 1;
   }

   if (unknownEvents.length > 0) {
      logger.warn(
         {
            type: 'indexer_unknown_events',
            unknownCount: unknownEvents.length,
            unknownByType,
            sampleEventIds: unknownEvents
               .slice(0, MAX_LOGGED_UNKNOWN_IDS)
               .map(getChainEventId),
         },
         'Indexer encountered unknown event types'
      );
   }

   return {
      dispatchedHandlers,
      matchedCount: events.length - unknownEvents.length,
      unknownCount: unknownEvents.length,
      unknownByType,
      unknownEvents,
   };
}
