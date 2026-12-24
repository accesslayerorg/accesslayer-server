# Adding an Indexer Event Handler

The indexer pipeline in `src/modules/indexer/pipeline/` separates event ingestion into four stages and routes events through a domain handler registry:

1. **Fetch** (`fetch.stage.ts`): accepts an event array or an `IndexerEventSource` and returns a copied batch.
2. **Decode** (`decode.stage.ts`): deduplicates by `(txHash, eventIndex)` and validates the minimal routing envelope (`eventType`, `txHash`, `eventIndex`) while preserving chain order.
3. **Dispatch** (`dispatch.stage.ts`): invokes registered handlers in deterministic `(order, registrationIndex)` order. Any event matched by zero handlers is counted and logged with `type: 'indexer_unknown_events'`.
4. **Checkpoint** (`checkpoint.stage.ts`): marks expired atomic swaps, computes a deterministic batch hash, and advances the shared `IndexedLedger` cursor once.

Because dispatch reads from the registry, adding a new event type does **not** require editing the core pipeline loop or `indexer-pipeline.service.ts`.

## Steps to Add a Handler

1. **Pick or create a domain module** under `src/modules/indexer/pipeline/handlers/`:
   - `keys.handler.ts` — key lifecycle, auctions, curves, fee schedules, snapshots
   - `trade.handler.ts` — trades and sunset flags
   - `governance.handler.ts` — proposals, polls, upgrades, treasury, badges, staking
   - `wallets.handler.ts` — recovery, whitelist, escrow orders, balance checkpoints, airdrops
   - `markets.handler.ts` — dividends, revenue share, LP, POL, marketplace, tips, campaigns
   - `social.handler.ts` — social metadata, TWAP, subscriptions

2. **Register your handler** using `registry.registerPredicate(...)` for simple per-event matching, or `registry.register(...)` when you want to lazily import a predicate module once per batch:

   ```typescript
   import type { IndexerHandlerRegistry } from '../types';

   export function registerMyDomainHandlers(
      registry: IndexerHandlerRegistry
   ): void {
      registry.registerPredicate({
         id: 'my-domain:my-event',
         domain: 'my-domain',
         order: 610, // lower runs first; pick a slot relative to dependencies
         eventTypes: ['MyEvent', 'MY_EVENT'],
         matches: event =>
            event.eventType === 'MyEvent' || event.eventType === 'MY_EVENT',
         handle: async events => {
            const { processMyEvents } =
               await import('../../my-domain-indexer.service');
            await processMyEvents(events);
         },
      });
   }
   ```

3. **If you created a new domain file**, call its `register*Handlers(registry)` function from `src/modules/indexer/pipeline/handlers/index.ts`.

4. **Keep handlers idempotent and throw on transient failures**:
   - Replaying the same ledger range must converge to the same database state.
   - If a handler throws, the error propagates out of the dispatch stage and the checkpoint stage does **not** advance `IndexedLedger`, so the batch is redelivered.
   - Do not advance `IndexedLedger` inside a domain handler when invoked from the pipeline.

5. **Add tests**:
   - Unit test the domain indexer service itself.
   - If your handler has ordering or cursor constraints, add a dispatch test using `processIndexerEvents` or `runIndexerPipeline(events, { registry })`.

## Inspecting Unknown Events

Any decoded event that matches zero registered handlers is:

- Counted in `DispatchStageResult.unknownCount` and grouped in `DispatchStageResult.unknownByType`
- Logged at `warn` level with `type: 'indexer_unknown_events'`, `unknownCount`, `unknownByType`, and up to 10 `sampleEventIds`

Unknown events do not fail the batch and do not block cursor progress.
