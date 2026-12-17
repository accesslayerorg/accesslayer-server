import { IndexerChainEvent } from '../../utils/indexer-event-processor.utils';
import {
   createDefaultHandlerRegistry,
   DomainEventHandler,
   EventDecoder,
   FetchSource,
   IndexerHandlerRegistry,
   PipelineRunResult,
   runCheckpointStage,
   runDecodeStage,
   runDispatchStage,
   runFetchStage,
} from './pipeline';

export {
   processTradeEvents,
   type TradeEventProcessingOptions,
} from './pipeline/handlers/trade.handler';
export { processSunsetFlaggedEvents } from './pipeline/handlers/sunset.handler';
export {
   IndexerHandlerRegistry,
   createDefaultHandlerRegistry,
   getUnknownEventCounts,
   getUnknownEventTotal,
   resetUnknownEventCounts,
   runFetchStage,
   runDecodeStage,
   runDispatchStage,
   runCheckpointStage,
} from './pipeline';
export type {
   CheckpointStageResult,
   DecodeStageResult,
   DispatchStageResult,
   DomainEventHandler,
   EventDecoder,
   FetchSource,
   FetchStageResult,
   PipelineRunResult,
   UnknownEventRecord,
   UnknownEventReport,
} from './pipeline';

export const defaultIndexerHandlerRegistry = createDefaultHandlerRegistry();

/**
 * Registers an additional domain handler on the default indexer registry.
 * New event types can be added without modifying the core pipeline loop.
 */
export function registerIndexerHandler(handler: DomainEventHandler): void {
   defaultIndexerHandlerRegistry.register(handler);
}

export interface IndexerPipelineOptions<TRaw = IndexerChainEvent> {
   /**
    * Advance the shared ledger cursor after all handlers succeed.
    * Defaults to `true`.
    */
   advanceCursor?: boolean;
   /** Custom handler registry (defaults to {@link defaultIndexerHandlerRegistry}). */
   registry?: IndexerHandlerRegistry;
   /** Optional raw event decoder for the decode stage. */
   decoder?: EventDecoder<TRaw>;
   /** Whether to deduplicate decoded events by `(txHash, eventIndex)`. Defaults to `true`. */
   dedupe?: boolean;
   /** Whether to count and log events not matched by any handler. Defaults to `true`. */
   reportUnknown?: boolean;
}

/**
 * Advances the shared ledger cursor to the highest ledger in the batch.
 *
 * The cursor is a single global checkpoint (`IndexedLedger`, id=1) that the
 * worker uses to resume polling, so it must only move forward over events
 * that have already been fully processed.
 */
export async function advanceIndexerCursorForBatch(
   events: IndexerChainEvent[]
): Promise<void> {
   await runCheckpointStage(events);
}

/**
 * Executes the full four-stage indexer pipeline:
 * 1. Fetch: resolve raw events from a batch array or async fetcher
 * 2. Decode: normalize, drop invalid entries, and deduplicate
 * 3. Dispatch: route events to registered domain handlers in deterministic order
 * 4. Checkpoint: advance the shared ledger cursor after all handlers succeed
 */
export async function runIndexerPipeline<TRaw = IndexerChainEvent>(
   source: FetchSource<TRaw>,
   options: IndexerPipelineOptions<TRaw> = {}
): Promise<PipelineRunResult<TRaw>> {
   const {
      advanceCursor = true,
      registry = defaultIndexerHandlerRegistry,
      decoder,
      dedupe = true,
      reportUnknown = true,
   } = options;

   const fetch = await runFetchStage(source);
   const decode = runDecodeStage(fetch.rawEvents, { decoder, dedupe });
   const dispatch = await runDispatchStage(decode.events, registry, {
      reportUnknown,
   });
   const checkpoint = await runCheckpointStage(decode.events, {
      advanceCursor,
   });

   return {
      fetch,
      decode,
      dispatch,
      checkpoint,
   };
}

/**
 * Processes a mixed batch of indexer events (trades, social metadata,
 * TWAPUpdated observations, governance, invoice protocol projections, etc.).
 *
 * Routes each event type to its registered domain handler and advances the
 * ledger cursor exactly once over the full batch.
 */
export async function processIndexerEvents(
   events: IndexerChainEvent[],
   options: IndexerPipelineOptions = {}
): Promise<void> {
   await runIndexerPipeline(events, options);
}
