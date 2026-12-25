import type { IndexerChainEvent } from '../../utils/indexer-event-processor.utils';
import {
   checkpointEventBatch,
   defaultHandlerRegistry,
   processTradeEvents,
   processSunsetFlaggedEvents,
   runIndexerPipeline,
   type TradeEventProcessingOptions,
   type PipelineRunResult,
   type IndexerHandlerRegistry,
} from './pipeline';

export type {
   TradeEventProcessingOptions,
   PipelineRunResult,
   IndexerHandlerRegistry,
};
export {
   defaultHandlerRegistry,
   processTradeEvents,
   processSunsetFlaggedEvents,
   runIndexerPipeline,
};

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
   await checkpointEventBatch(events);
}

/**
 * Processes a mixed batch of indexer events through the staged pipeline:
 * fetch → decode → dispatch (via the domain handler registry) → checkpoint.
 *
 * Routes each event type to its registered domain handler and advances the
 * ledger cursor exactly once over the full batch. Unknown event types are
 * counted and logged without blocking cursor progress.
 */
export async function processIndexerEvents(
   events: IndexerChainEvent[],
   options: { advanceCursor?: boolean } = {}
): Promise<void> {
   await runIndexerPipeline(events, options);
}
