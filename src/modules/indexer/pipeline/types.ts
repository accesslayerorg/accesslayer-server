import { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';

/**
 * Source of raw events for the fetch stage.
 * Callers can either supply an already-fetched batch (push model) or
 * provide a fetcher callback for a ledger range / cursor (pull model).
 */
export type FetchSource<TRaw = IndexerChainEvent> =
   | TRaw[]
   | (() => Promise<TRaw[]>);

/**
 * Output of the fetch stage before decoding or deduplication.
 */
export interface FetchStageResult<TRaw = IndexerChainEvent> {
   rawEvents: TRaw[];
   fetchedCount: number;
}

/**
 * Function that converts a raw event into an {@link IndexerChainEvent},
 * returning `null` to drop an unparseable or irrelevant raw event.
 */
export type EventDecoder<TRaw = IndexerChainEvent> = (
   rawEvent: TRaw
) => IndexerChainEvent | null;

/**
 * Output of the decode stage: normalized, deduplicated events ready for dispatch.
 */
export interface DecodeStageResult {
   events: IndexerChainEvent[];
   rawCount: number;
   decodedCount: number;
   dedupedCount: number;
   droppedCount: number;
}

/**
 * A domain event handler registered with {@link IndexerHandlerRegistry}.
 *
 * Adding a new event type only requires registering a handler — the core
 * dispatch loop never needs to be edited.
 */
export interface DomainEventHandler {
   /** Unique identifier for this handler (e.g. 'twap', 'trade', 'whitelist'). */
   id: string;
   /** Domain name for grouping and diagnostics (e.g. 'pricing', 'trades'). */
   domain: string;
   /**
    * Execution priority (lower runs first). Handlers with equal priority
    * execute in registration order. Defaults to 100.
    */
   priority?: number;
   /**
    * Selects matching events from the decoded batch.
    * May be synchronous or asynchronous (e.g. for lazy-loaded matchers).
    */
   selectEvents: (
      events: IndexerChainEvent[]
   ) => IndexerChainEvent[] | Promise<IndexerChainEvent[]>;
   /**
    * Processes the matched events in batch order.
    * Must be idempotent and preserve transaction boundaries.
    */
   handle: (events: IndexerChainEvent[]) => Promise<void>;
}

/**
 * Per-event summary recorded when no registered handler matches an event.
 */
export interface UnknownEventRecord {
   eventType: string;
   eventId: string;
   txHash: string;
   eventIndex: number;
   ledger?: number;
}

/**
 * Aggregated report produced by the dispatch stage for unknown events.
 */
export interface UnknownEventReport {
   totalCount: number;
   countsByType: Record<string, number>;
   events: UnknownEventRecord[];
}

/**
 * Output of the dispatch stage.
 */
export interface DispatchStageResult {
   dispatchedHandlerIds: string[];
   matchedEventCount: number;
   unknownEvents: UnknownEventReport;
}

/**
 * Output of the checkpoint stage.
 */
export interface CheckpointStageResult {
   advanced: boolean;
   maxLedger: number | null;
   cursor: string | null;
   batchHash: string | null;
}

/**
 * Combined result of running all pipeline stages.
 */
export interface PipelineRunResult<TRaw = IndexerChainEvent> {
   fetch: FetchStageResult<TRaw>;
   decode: DecodeStageResult;
   dispatch: DispatchStageResult;
   checkpoint: CheckpointStageResult;
}
