jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      indexedLedger: { upsert: jest.fn() },
   },
}));

jest.mock('../../../utils/logger.utils', () => ({
   logger: {
      warn: jest.fn(),
      info: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
      isLevelEnabled: jest.fn().mockReturnValue(false),
   },
}));

jest.mock('../atomic-swap-indexer.service', () => ({
   SWAP_EVENT_TYPES: new Set(),
   processAtomicSwapEvent: jest.fn(),
   markExpiredSwaps: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../ledger-gap-detection.service', () => ({
   updateIndexedLedger: jest.fn().mockResolvedValue(undefined),
}));

import { logger } from '../../../utils/logger.utils';
import { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { markExpiredSwaps } from '../atomic-swap-indexer.service';
import { updateIndexedLedger } from '../ledger-gap-detection.service';
import {
   computeBatchHash,
   createDefaultHandlerRegistry,
   getUnknownEventCounts,
   getUnknownEventTotal,
   IndexerHandlerRegistry,
   resetUnknownEventCounts,
   runCheckpointStage,
   runDecodeStage,
   runDispatchStage,
   runFetchStage,
} from './index';
import { runIndexerPipeline } from '../indexer-pipeline.service';

const mockLogger = logger as unknown as { warn: jest.Mock };
const mockMarkExpiredSwaps = markExpiredSwaps as jest.Mock;
const mockUpdateIndexedLedger = updateIndexedLedger as jest.Mock;

function makeEvent(
   overrides: Partial<IndexerChainEvent> = {}
): IndexerChainEvent {
   return {
      txHash: 'tx-1',
      eventIndex: 0,
      eventType: 'TEST_EVENT',
      ledger: 100,
      ...overrides,
   };
}

describe('Indexer pipeline stages & handler registry', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      resetUnknownEventCounts();
   });

   describe('Fetch stage', () => {
      it('resolves an array source directly', async () => {
         const batch = [makeEvent({ txHash: 'a' }), makeEvent({ txHash: 'b' })];
         const result = await runFetchStage(batch);

         expect(result.fetchedCount).toBe(2);
         expect(result.rawEvents).toBe(batch);
      });

      it('resolves an async fetcher callback', async () => {
         const batch = [makeEvent({ txHash: 'async-1', ledger: 250 })];
         const fetcher = jest.fn().mockResolvedValue(batch);

         const result = await runFetchStage(fetcher);

         expect(fetcher).toHaveBeenCalledTimes(1);
         expect(result.fetchedCount).toBe(1);
         expect(result.rawEvents).toEqual(batch);
      });
   });

   describe('Decode stage', () => {
      it('drops invalid entries and deduplicates by (txHash, eventIndex) preserving order', () => {
         const e1 = makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 10 });
         const e1Dup = makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 10 });
         const e2 = makeEvent({ txHash: 'tx-2', eventIndex: 1, ledger: 11 });

         const result = runDecodeStage([
            null as any,
            { txHash: 'missing-type', eventIndex: 0 } as any,
            e1,
            e1Dup,
            e2,
         ]);

         expect(result.rawCount).toBe(5);
         expect(result.decodedCount).toBe(3);
         expect(result.droppedCount).toBe(2);
         expect(result.dedupedCount).toBe(2);
         expect(result.events).toEqual([e1, e2]);
      });

      it('supports custom decoders and optional dedupe disable', () => {
         const raw = [{ kind: 'custom', hash: 'h1', idx: 0, seq: 50 }];
         const result = runDecodeStage(raw, {
            dedupe: false,
            decoder: item =>
               item.kind === 'custom'
                  ? {
                       txHash: item.hash,
                       eventIndex: item.idx,
                       eventType: 'CUSTOM_DECODED',
                       ledger: item.seq,
                    }
                  : null,
         });

         expect(result.events).toEqual([
            {
               txHash: 'h1',
               eventIndex: 0,
               eventType: 'CUSTOM_DECODED',
               ledger: 50,
            },
         ]);
      });
   });

   describe('Handler registry', () => {
      it('orders handlers by priority and breaks ties by registration order', () => {
         const registry = new IndexerHandlerRegistry();
         registry.register({
            id: 'second-default',
            domain: 'test',
            selectEvents: () => [],
            handle: async () => {},
         });
         registry.register({
            id: 'high-priority',
            domain: 'test',
            priority: 10,
            selectEvents: () => [],
            handle: async () => {},
         });
         registry.register({
            id: 'third-default',
            domain: 'test',
            selectEvents: () => [],
            handle: async () => {},
         });

         expect(registry.list().map(h => h.id)).toEqual([
            'high-priority',
            'second-default',
            'third-default',
         ]);
      });

      it('rejects duplicate or empty handler ids and supports clone/unregister', () => {
         const registry = new IndexerHandlerRegistry();
         expect(() =>
            registry.register({
               id: '   ',
               domain: 'test',
               selectEvents: () => [],
               handle: async () => {},
            })
         ).toThrow('Handler id must be a non-empty string');

         registry.register({
            id: 'alpha',
            domain: 'test',
            selectEvents: () => [],
            handle: async () => {},
         });
         expect(() =>
            registry.register({
               id: 'alpha',
               domain: 'test',
               selectEvents: () => [],
               handle: async () => {},
            })
         ).toThrow('Indexer handler "alpha" is already registered');

         const cloned = registry.clone();
         expect(cloned.has('alpha')).toBe(true);
         expect(cloned.unregister('alpha')).toBe(true);
         expect(cloned.has('alpha')).toBe(false);
         expect(registry.has('alpha')).toBe(true);
      });

      it('builds the default registry with all domain handlers and unique ids', () => {
         const registry = createDefaultHandlerRegistry();
         const handlers = registry.list();
         expect(handlers.length).toBeGreaterThan(30);
         const ids = new Set(handlers.map(h => h.id));
         expect(ids.size).toBe(handlers.length);
      });
   });

   describe('Dispatch stage', () => {
      it('dispatches to registered handlers in order without touching the core loop', async () => {
         const executionOrder: string[] = [];
         const registry = new IndexerHandlerRegistry()
            .register({
               id: 'later',
               domain: 'b',
               priority: 200,
               selectEvents: events =>
                  events.filter(e => e.eventType === 'EVT_A'),
               handle: async events => {
                  executionOrder.push(`later:${events.length}`);
               },
            })
            .register({
               id: 'earlier',
               domain: 'a',
               priority: 50,
               selectEvents: events =>
                  events.filter(e => e.eventType === 'EVT_A'),
               handle: async events => {
                  executionOrder.push(`earlier:${events.length}`);
               },
            });

         const evt = makeEvent({ eventType: 'EVT_A' });
         const result = await runDispatchStage([evt], registry);

         expect(executionOrder).toEqual(['earlier:1', 'later:1']);
         expect(result.dispatchedHandlerIds).toEqual(['earlier', 'later']);
         expect(result.matchedEventCount).toBe(1);
         expect(result.unknownEvents.totalCount).toBe(0);
      });

      it('counts and logs unknown events', async () => {
         const registry = new IndexerHandlerRegistry().register({
            id: 'known-only',
            domain: 'test',
            selectEvents: events =>
               events.filter(e => e.eventType === 'KNOWN_EVENT'),
            handle: async () => {},
         });

         const known = makeEvent({
            txHash: 'tx-k',
            eventIndex: 0,
            eventType: 'KNOWN_EVENT',
            ledger: 100,
         });
         const unknown1 = makeEvent({
            txHash: 'tx-u1',
            eventIndex: 0,
            eventType: 'MYSTERY_EVENT',
            ledger: 101,
         });
         const unknown2 = makeEvent({
            txHash: 'tx-u2',
            eventIndex: 1,
            eventType: 'MYSTERY_EVENT',
            ledger: 102,
         });
         const unknown3 = makeEvent({
            txHash: 'tx-u3',
            eventIndex: 0,
            eventType: 'OTHER_UNKNOWN',
            ledger: 103,
         });

         const result = await runDispatchStage(
            [known, unknown1, unknown2, unknown3],
            registry
         );

         expect(result.matchedEventCount).toBe(1);
         expect(result.unknownEvents.totalCount).toBe(3);
         expect(result.unknownEvents.countsByType).toEqual({
            MYSTERY_EVENT: 2,
            OTHER_UNKNOWN: 1,
         });
         expect(result.unknownEvents.events).toHaveLength(3);
         expect(getUnknownEventTotal()).toBe(3);
         expect(getUnknownEventCounts()).toEqual({
            MYSTERY_EVENT: 2,
            OTHER_UNKNOWN: 1,
         });
         expect(mockLogger.warn).toHaveBeenCalledWith(
            expect.objectContaining({
               type: 'indexer_unknown_events',
               unknownCount: 3,
               countsByType: {
                  MYSTERY_EVENT: 2,
                  OTHER_UNKNOWN: 1,
               },
            }),
            'Indexer encountered 3 unknown event(s)'
         );
      });
   });

   describe('Checkpoint stage', () => {
      it('skips cursor advancement when advanceCursor is false', async () => {
         const result = await runCheckpointStage([makeEvent({ ledger: 500 })], {
            advanceCursor: false,
         });

         expect(result).toEqual({
            advanced: false,
            maxLedger: null,
            cursor: null,
            batchHash: null,
         });
         expect(mockMarkExpiredSwaps).not.toHaveBeenCalled();
         expect(mockUpdateIndexedLedger).not.toHaveBeenCalled();
      });

      it('deduplicates events and advances cursor to max ledger', async () => {
         const events = [
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 400 }),
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 400 }),
            makeEvent({ txHash: 'tx-2', eventIndex: 0, ledger: 405 }),
         ];

         const result = await runCheckpointStage(events);
         const expectedHash = computeBatchHash([events[0], events[2]]);

         expect(result).toEqual({
            advanced: true,
            maxLedger: 405,
            cursor: '405-000',
            batchHash: expectedHash,
         });
         expect(mockMarkExpiredSwaps).toHaveBeenCalledTimes(1);
         expect(mockUpdateIndexedLedger).toHaveBeenCalledWith(
            405,
            '405-000',
            expectedHash
         );
      });
   });

   describe('End-to-end pipeline & replay determinism', () => {
      it('replaying a fixed ledger range produces identical state and checkpoint', async () => {
         const state = new Map<string, number>();
         const registry = new IndexerHandlerRegistry().register({
            id: 'idempotent-counter',
            domain: 'test',
            selectEvents: events =>
               events.filter(e => e.eventType === 'SET_VALUE'),
            handle: async events => {
               for (const event of events) {
                  state.set(String(event.key), Number(event.value));
               }
            },
         });

         const batch = [
            makeEvent({
               txHash: 'tx-10',
               eventIndex: 0,
               eventType: 'SET_VALUE',
               ledger: 1000,
               key: 'k1',
               value: 42,
            }),
            makeEvent({
               txHash: 'tx-11',
               eventIndex: 0,
               eventType: 'SET_VALUE',
               ledger: 1001,
               key: 'k2',
               value: 99,
            }),
         ];

         const firstRun = await runIndexerPipeline(batch, { registry });
         const snapshotAfterFirst = new Map(state);

         const secondRun = await runIndexerPipeline(batch, { registry });
         const snapshotAfterSecond = new Map(state);

         expect(snapshotAfterSecond).toEqual(snapshotAfterFirst);
         expect(secondRun).toEqual(firstRun);
      });

      it('does not advance checkpoint when a handler throws', async () => {
         const registry = new IndexerHandlerRegistry().register({
            id: 'failing-handler',
            domain: 'test',
            selectEvents: events => events,
            handle: async () => {
               throw new Error('handler failure');
            },
         });

         await expect(
            runIndexerPipeline([makeEvent({ ledger: 777 })], { registry })
         ).rejects.toThrow('handler failure');

         expect(mockUpdateIndexedLedger).not.toHaveBeenCalled();
      });
   });
});
