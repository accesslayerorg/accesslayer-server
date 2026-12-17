import { dedupeChainEvents } from '../../../utils/indexer-dedupe.utils';
import { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { DecodeStageResult, EventDecoder } from './types';

export interface DecodeStageOptions<TRaw = IndexerChainEvent> {
   /**
    * Optional decoder converting raw events into {@link IndexerChainEvent}.
    * Returning `null` drops the raw event. Defaults to validating that the
    * raw event is a non-null object with a non-empty string `eventType`.
    */
   decoder?: EventDecoder<TRaw>;
   /** Whether to deduplicate by `(txHash, eventIndex)`. Defaults to `true`. */
   dedupe?: boolean;
}

function defaultDecodeEvent<TRaw>(rawEvent: TRaw): IndexerChainEvent | null {
   if (
      rawEvent === null ||
      rawEvent === undefined ||
      typeof rawEvent !== 'object'
   ) {
      return null;
   }
   const candidate = rawEvent as Partial<IndexerChainEvent>;
   if (
      typeof candidate.eventType !== 'string' ||
      candidate.eventType.trim() === ''
   ) {
      return null;
   }
   return candidate as IndexerChainEvent;
}

/**
 * Decode stage: normalizes raw events into {@link IndexerChainEvent}s,
 * drops invalid/unparseable entries, and deduplicates by `(txHash, eventIndex)`
 * while preserving original batch ordering.
 */
export function runDecodeStage<TRaw = IndexerChainEvent>(
   rawEvents: TRaw[],
   options: DecodeStageOptions<TRaw> = {}
): DecodeStageResult {
   const decoder = options.decoder ?? defaultDecodeEvent;
   const dedupe = options.dedupe ?? true;

   const decoded: IndexerChainEvent[] = [];
   for (const raw of rawEvents) {
      const event = decoder(raw);
      if (event !== null) {
         decoded.push(event);
      }
   }

   const events = dedupe ? dedupeChainEvents(decoded) : decoded;

   return {
      events,
      rawCount: rawEvents.length,
      decodedCount: decoded.length,
      dedupedCount: events.length,
      droppedCount: rawEvents.length - decoded.length,
   };
}
