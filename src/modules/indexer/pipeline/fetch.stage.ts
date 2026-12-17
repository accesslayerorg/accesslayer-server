import { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { FetchSource, FetchStageResult } from './types';

/**
 * Fetch stage: resolves a batch of raw chain events from either an
 * already-materialized array (push) or an async fetcher callback (pull).
 */
export async function runFetchStage<TRaw = IndexerChainEvent>(
   source: FetchSource<TRaw>
): Promise<FetchStageResult<TRaw>> {
   const rawEvents = typeof source === 'function' ? await source() : source;
   return {
      rawEvents,
      fetchedCount: rawEvents.length,
   };
}
