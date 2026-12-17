# Adding an Indexer Event Handler

The indexer pipeline in [`src/modules/indexer/indexer-pipeline.service.ts`](../../src/modules/indexer/indexer-pipeline.service.ts) is split into four stages under [`src/modules/indexer/pipeline/`](../../src/modules/indexer/pipeline/):

1. **Fetch** (`fetch.stage.ts`): resolves raw events from a batch array or async fetcher callback.
2. **Decode** (`decode.stage.ts`): normalizes raw events, drops invalid entries, and deduplicates by `(txHash, eventIndex)` while preserving batch order.
3. **Dispatch** (`dispatch.stage.ts`): routes decoded events through `IndexerHandlerRegistry` in deterministic `priority` / registration order, then counts and logs any unmatched (unknown) events.
4. **Checkpoint** (`checkpoint.stage.ts`): marks expired swaps and advances `IndexedLedger` (`id = 1`) only after all handlers succeed.

Adding a new on-chain event type does **not** require editing the core pipeline loop.

## Step 1: Implement your idempotent domain indexer

Create or update your domain indexer service (e.g. `src/modules/indexer/my-feature-indexer.service.ts`) so that processing a batch is idempotent and preserves transaction boundaries. See [Indexer Contributor Expectations](./CONTRIBUTOR_EXPECTATIONS.md) for invariants.

## Step 2: Define a `DomainEventHandler`

Add a `DomainEventHandler` entry in the appropriate domain handler file under [`src/modules/indexer/pipeline/handlers/`](../../src/modules/indexer/pipeline/handlers/) (or create a new `*.handlers.ts` file if introducing a new domain):

```typescript
import { DomainEventHandler } from '../types';

export const myFeatureHandler: DomainEventHandler = {
   id: 'my-feature',
   domain: 'my-domain',
   priority: 500, // lower runs first; default is 100
   selectEvents: events =>
      events.filter(
         event =>
            event.eventType === 'MY_FEATURE_EVENT' ||
            event.eventType === 'MyFeatureEvent'
      ),
   handle: async events => {
      const { processMyFeatureEvents } =
         await import('../../my-feature-indexer.service');
      await processMyFeatureEvents(events);
   },
};
```

Tips:

- Keep heavy service imports lazy (`await import(...)`) inside `selectEvents` / `handle` so unit tests that mock only a subset of services do not pull in unrelated Prisma or Redis dependencies.
- Set `priority` if your handler must run before or after another domain handler (for example, `fee-schedule-lock` runs at `priority: 130` before `trade` at `priority: 410`).

## Step 3: Register the handler

If you created a new `*.handlers.ts` file, register it in [`createDefaultHandlerRegistry`](../../src/modules/indexer/pipeline/handlers/index.ts):

```typescript
export function createDefaultHandlerRegistry(): IndexerHandlerRegistry {
   return (
      new IndexerHandlerRegistry()
         .registerMany(keysHandlers)
         // ...
         .registerMany(myFeatureHandlers)
   );
}
```

For runtime or test-only registration, you can also call `registerIndexerHandler(handler)` or pass a custom `registry` to `runIndexerPipeline(events, { registry })`.

## Step 4: Add tests

Add unit/dispatch tests verifying:

- Your handler is selected and invoked for its event types.
- Replaying the same batch produces the same database/read-model state.
- Failures prevent the checkpoint cursor from advancing.

Run the stage tests and targeted dispatch tests:

```bash
pnpm test --runInBand src/modules/indexer/pipeline/pipeline-stages.test.ts
```
