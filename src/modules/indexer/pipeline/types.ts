import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';

/**
 * A single registered event handler owned by a domain module.
 *
 * Adding a new event type only requires registering a handler in its domain
 * module — the core dispatch loop never needs to change.
 */
export interface IndexerEventHandler {
   /** Unique handler identifier, e.g. `keys:fee-schedule` or `markets:dividends`. */
   readonly id: string;
   /** Logical domain name owning this handler (e.g. `trade`, `keys`, `governance`). */
   readonly domain: string;
   /**
    * Execution order within a batch (lower numbers run first).
    * Ties preserve registration order.
    */
   readonly order?: number;
   /**
    * Optional static list of event types handled by this entry, for
    * introspection and documentation.
    */
   readonly eventTypes?: readonly string[];
   /**
    * Selects events in the current batch that belong to this handler,
    * preserving their relative order. May be async when a handler lazily
    * loads its predicate module.
    */
   select: (
      events: IndexerChainEvent[]
   ) => IndexerChainEvent[] | Promise<IndexerChainEvent[]>;
   /**
    * Processes the matched events in order. Any thrown error aborts the
    * batch before the checkpoint stage advances the cursor.
    */
   handle: (events: IndexerChainEvent[]) => Promise<void>;
}

/**
 * Helper option for registering a handler with a per-event predicate.
 */
export interface PredicateHandlerDefinition {
   readonly id: string;
   readonly domain: string;
   readonly order?: number;
   readonly eventTypes?: readonly string[];
   matches: (event: IndexerChainEvent) => boolean;
   handle: (events: IndexerChainEvent[]) => Promise<void>;
}

/**
 * Registry that stores domain event handlers in deterministic execution order.
 */
export interface IndexerHandlerRegistry {
   /** Registers a batch-selecting handler. Throws on duplicate handler id. */
   register(handler: IndexerEventHandler): IndexerHandlerRegistry;
   /** Convenience helper for registering a handler using a per-event predicate. */
   registerPredicate(
      definition: PredicateHandlerDefinition
   ): IndexerHandlerRegistry;
   /** Returns all registered handlers sorted by `(order, registrationIndex)`. */
   getHandlers(): readonly IndexerEventHandler[];
   /** Returns the sorted unique domain names represented in this registry. */
   listDomains(): string[];
   /** Returns true when a handler with the given id is registered. */
   has(id: string): boolean;
   /** Removes all registered handlers (useful in isolated unit tests). */
   clear(): void;
}

/**
 * Optional event source accepted by the fetch stage.
 */
export interface IndexerEventSource {
   fetchEvents: () => Promise<IndexerChainEvent[]>;
}

/**
 * Output of the fetch stage.
 */
export interface FetchStageResult {
   events: IndexerChainEvent[];
   rawCount: number;
}

/**
 * Output of the decode stage.
 */
export interface DecodeStageResult {
   /** Deduplicated, valid events in their original relative order. */
   events: IndexerChainEvent[];
   /** Raw event count before deduplication and validation. */
   rawCount: number;
   /** Number of duplicate `(txHash, eventIndex)` events dropped. */
   duplicateCount: number;
   /** Events missing a required envelope field (`eventType`, `txHash`, `eventIndex`). */
   invalidEvents: Array<{
      event: IndexerChainEvent;
      reason: string;
   }>;
}

/**
 * Output of the dispatch stage.
 */
export interface DispatchStageResult {
   /** IDs of handlers that matched at least one event and ran. */
   dispatchedHandlers: string[];
   /** Number of events matched by at least one registered handler. */
   matchedCount: number;
   /** Number of events matched by zero registered handlers. */
   unknownCount: number;
   /** Count of unknown events grouped by `eventType`. */
   unknownByType: Record<string, number>;
   /** The unknown events themselves (in input order). */
   unknownEvents: IndexerChainEvent[];
}

/**
 * Output of the checkpoint stage.
 */
export interface CheckpointStageResult {
   /** Whether the shared `IndexedLedger` cursor was advanced. */
   advanced: boolean;
   /** Highest ledger sequence observed in the batch, or `null` if none. */
   maxLedger: number | null;
   /** Cursor string written to `IndexedLedger`, or `null` if not advanced. */
   cursor: string | null;
   /** Short SHA-256 hash over sorted `txHash:eventIndex` identifiers. */
   batchHash: string | null;
}

/**
 * Aggregate result returned by running the full staged pipeline.
 */
export interface PipelineRunResult {
   fetch: FetchStageResult;
   decode: DecodeStageResult;
   dispatch: DispatchStageResult;
   checkpoint: CheckpointStageResult;
}
