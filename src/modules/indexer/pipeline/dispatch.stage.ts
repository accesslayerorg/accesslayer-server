import { logger } from '../../../utils/logger.utils';
import {
   getChainEventId,
   IndexerChainEvent,
} from '../../../utils/indexer-event-processor.utils';
import { IndexerHandlerRegistry } from './handler-registry';
import {
   DispatchStageResult,
   UnknownEventRecord,
   UnknownEventReport,
} from './types';

const unknownEventCountsByType = new Map<string, number>();

export function getUnknownEventCounts(): Record<string, number> {
   return Object.fromEntries(unknownEventCountsByType.entries());
}

export function getUnknownEventTotal(): number {
   let total = 0;
   for (const count of unknownEventCountsByType.values()) {
      total += count;
   }
   return total;
}

export function resetUnknownEventCounts(): void {
   unknownEventCountsByType.clear();
}

function recordUnknownEvents(events: IndexerChainEvent[]): UnknownEventReport {
   const countsByType: Record<string, number> = {};
   const records: UnknownEventRecord[] = [];

   for (const event of events) {
      const eventType = event.eventType || 'UNKNOWN';
      countsByType[eventType] = (countsByType[eventType] ?? 0) + 1;
      unknownEventCountsByType.set(
         eventType,
         (unknownEventCountsByType.get(eventType) ?? 0) + 1
      );
      records.push({
         eventType,
         eventId: getChainEventId(event),
         txHash: event.txHash,
         eventIndex: event.eventIndex,
         ledger: event.ledger,
      });
   }

   return {
      totalCount: records.length,
      countsByType,
      events: records,
   };
}

export interface DispatchStageOptions {
   /**
    * Whether to log and count events that match no registered handler.
    * Defaults to `true`.
    */
   reportUnknown?: boolean;
}

/**
 * Dispatch stage: routes decoded events to all matching domain handlers in
 * deterministic priority/registration order, then counts and logs any events
 * not claimed by any registered handler.
 */
export async function runDispatchStage(
   events: IndexerChainEvent[],
   registry: IndexerHandlerRegistry,
   options: DispatchStageOptions = {}
): Promise<DispatchStageResult> {
   const { reportUnknown = true } = options;
   const handlers = registry.list();
   const matchedEvents = new Set<IndexerChainEvent>();
   const dispatchedHandlerIds: string[] = [];

   for (const handler of handlers) {
      const matched = await handler.selectEvents(events);
      if (matched.length > 0) {
         for (const event of matched) {
            matchedEvents.add(event);
         }
         dispatchedHandlerIds.push(handler.id);
         await handler.handle(matched);
      }
   }

   const unmatched = events.filter(event => !matchedEvents.has(event));
   const unknownEvents: UnknownEventReport =
      unmatched.length > 0 && reportUnknown
         ? recordUnknownEvents(unmatched)
         : {
              totalCount: unmatched.length,
              countsByType: {},
              events: [],
           };

   if (unmatched.length > 0 && reportUnknown) {
      logger.warn(
         {
            type: 'indexer_unknown_events',
            unknownCount: unknownEvents.totalCount,
            countsByType: unknownEvents.countsByType,
            events: unknownEvents.events,
         },
         `Indexer encountered ${unknownEvents.totalCount} unknown event(s)`
      );
   }

   return {
      dispatchedHandlerIds,
      matchedEventCount: matchedEvents.size,
      unknownEvents,
   };
}
