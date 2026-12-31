import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { fetchEventBatch } from './fetch.stage';
import { decodeEventBatch } from './decode.stage';
import { dispatchEventBatch } from './dispatch.stage';
import { checkpointEventBatch } from './checkpoint.stage';
import { defaultHandlerRegistry } from './registry';
import { registerDefaultDomainHandlers } from './handlers';
import type {
   IndexerEventSource,
   IndexerHandlerRegistry,
   PipelineRunResult,
} from './types';

// Ensure the default registry has all built-in domain handlers registered once.
registerDefaultDomainHandlers(defaultHandlerRegistry);

export interface RunIndexerPipelineOptions {
   /**
    * Advance the shared ledger cursor after dispatch completes.
    * Defaults to `true`.
    */
   advanceCursor?: boolean;
   /**
    * Override the handler registry (useful for isolated tests or custom replay).
    */
   registry?: IndexerHandlerRegistry;
}

/**
 * Runs the staged indexer pipeline end to end:
 *   1. Fetch      — load or copy the incoming event batch
 *   2. Decode     — dedupe by `(txHash, eventIndex)` and validate envelopes
 *   3. Dispatch   — route events through registered domain handlers in order
 *                   and count/log unknown events
 *   4. Checkpoint — advance the shared `IndexedLedger` cursor once
 */
export async function runIndexerPipeline(
   input: IndexerChainEvent[] | IndexerEventSource,
   options: RunIndexerPipelineOptions = {}
): Promise<PipelineRunResult> {
   const registry = options.registry ?? defaultHandlerRegistry;

   const fetch = await fetchEventBatch(input);
   const decode = decodeEventBatch(fetch.events);
   const dispatch = await dispatchEventBatch(decode.events, registry);

   const checkpoint =
      options.advanceCursor === false
         ? {
              advanced: false,
              maxLedger: null,
              cursor: null,
              batchHash: null,
           }
         : await checkpointEventBatch(decode.events);

   return {
      fetch,
      decode,
      dispatch,
      checkpoint,
   };
}

export * from './types';
export { createHandlerRegistry, defaultHandlerRegistry } from './registry';
export { fetchEventBatch } from './fetch.stage';
export { decodeEventBatch } from './decode.stage';
export { dispatchEventBatch } from './dispatch.stage';
export {
   checkpointEventBatch,
   computePipelineBatchHash,
} from './checkpoint.stage';
export {
   registerDefaultDomainHandlers,
   processTradeEvents,
   processSunsetFlaggedEvents,
   type TradeEventProcessingOptions,
} from './handlers';
