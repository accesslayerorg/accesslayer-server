import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import type { FetchStageResult, IndexerEventSource } from './types';

/**
 * Fetch stage: normalizes either an already-loaded batch of chain events or
 * an injectable {@link IndexerEventSource} into a raw event array.
 *
 * Keeping this stage separate allows callers (the worker, backfill runner,
 * tests, and replay tooling) to swap sources without touching decode,
 * dispatch, or checkpoint logic.
 */
export async function fetchEventBatch(
   input: IndexerChainEvent[] | IndexerEventSource
): Promise<FetchStageResult> {
   const events = Array.isArray(input) ? input : await input.fetchEvents();
   return {
      events: [...events],
      rawCount: events.length,
   };
}
