jest.mock('../../../utils/prisma.utils', () => ({
   prisma: {
      indexedLedger: { upsert: jest.fn() },
      atomicSwap: { updateMany: jest.fn() },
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
   SWAP_EVENT_TYPES: new Set<string>(),
   processAtomicSwapEvent: jest.fn(),
   markExpiredSwaps: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../ledger-gap-detection.service', () => ({
   updateIndexedLedger: jest.fn().mockResolvedValue(undefined),
}));

import { logger } from '../../../utils/logger.utils';
import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { markExpiredSwaps } from '../atomic-swap-indexer.service';
import { updateIndexedLedger } from '../ledger-gap-detection.service';
import {
   checkpointEventBatch,
   computePipelineBatchHash,
   createHandlerRegistry,
   decodeEventBatch,
   defaultHandlerRegistry,
   dispatchEventBatch,
   fetchEventBatch,
   runIndexerPipeline,
} from './index';

const mockLoggerWarn = logger.warn as jest.Mock;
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

describe('indexer pipeline stages', () => {
   beforeEach(() => {
      jest.clearAllMocks();
   });

   describe('fetchEventBatch', () => {
      it('copies array input without mutating the caller array', async () => {
         const input = [makeEvent()];
         const result = await fetchEventBatch(input);

         expect(result.rawCount).toBe(1);
         expect(result.events).toEqual(input);
         expect(result.events).not.toBe(input);
      });

      it('loads events from an injectable EventSource', async () => {
         const expected = [
            makeEvent({ txHash: 'tx-a', ledger: 10 }),
            makeEvent({ txHash: 'tx-b', ledger: 11 }),
         ];
         const fetchEvents = jest.fn().mockResolvedValue(expected);

         const result = await fetchEventBatch({ fetchEvents });

         expect(fetchEvents).toHaveBeenCalledTimes(1);
         expect(result.rawCount).toBe(2);
         expect(result.events).toEqual(expected);
      });
   });

   describe('decodeEventBatch', () => {
      it('deduplicates by (txHash, eventIndex) and preserves order', () => {
         const events = [
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 10 }),
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 10 }),
            makeEvent({ txHash: 'tx-2', eventIndex: 1, ledger: 11 }),
            makeEvent({ txHash: 'tx-1', eventIndex: 1, ledger: 10 }),
         ];

         const decoded = decodeEventBatch(events);

         expect(decoded.rawCount).toBe(4);
         expect(decoded.duplicateCount).toBe(1);
         expect(decoded.invalidEvents).toHaveLength(0);
         expect(decoded.events.map(e => `${e.txHash}:${e.eventIndex}`)).toEqual(
            ['tx-1:0', 'tx-2:1', 'tx-1:1']
         );
      });

      it('filters and warns on events with invalid routing envelopes', () => {
         const decoded = decodeEventBatch([
            makeEvent({ txHash: 'tx-valid', eventIndex: 0 }),
            makeEvent({ txHash: '', eventIndex: 0 }),
            makeEvent({ txHash: 'tx-bad-type', eventType: '' }),
            makeEvent({ txHash: 'tx-bad-idx', eventIndex: -1 }),
         ]);

         expect(decoded.events).toHaveLength(1);
         expect(decoded.events[0].txHash).toBe('tx-valid');
         expect(decoded.invalidEvents).toHaveLength(3);
         expect(mockLoggerWarn).toHaveBeenCalledTimes(3);
         expect(mockLoggerWarn).toHaveBeenCalledWith(
            expect.objectContaining({
               type: 'indexer_invalid_event',
               reason: 'missing or invalid txHash',
            }),
            expect.any(String)
         );
      });
   });

   describe('createHandlerRegistry', () => {
      it('sorts handlers by order and breaks ties by registration order', () => {
         const registry = createHandlerRegistry();
         registry
            .registerPredicate({
               id: 'domain:late',
               domain: 'b',
               order: 20,
               matches: () => true,
               handle: async () => undefined,
            })
            .registerPredicate({
               id: 'domain:first',
               domain: 'a',
               order: 10,
               matches: () => true,
               handle: async () => undefined,
            })
            .registerPredicate({
               id: 'domain:first-tie',
               domain: 'a',
               order: 10,
               matches: () => true,
               handle: async () => undefined,
            });

         expect(registry.getHandlers().map(h => h.id)).toEqual([
            'domain:first',
            'domain:first-tie',
            'domain:late',
         ]);
         expect(registry.listDomains()).toEqual(['a', 'b']);
         expect(registry.has('domain:first')).toBe(true);
         expect(registry.has('domain:missing')).toBe(false);
      });

      it('rejects duplicate handler IDs', () => {
         const registry = createHandlerRegistry();
         registry.registerPredicate({
            id: 'dup:handler',
            domain: 'test',
            matches: () => false,
            handle: async () => undefined,
         });

         expect(() =>
            registry.registerPredicate({
               id: 'dup:handler',
               domain: 'test',
               matches: () => false,
               handle: async () => undefined,
            })
         ).toThrow(/already registered/);
      });

      it('contains all built-in domain handlers in non-decreasing order', () => {
         expect(defaultHandlerRegistry.listDomains()).toEqual([
            'governance',
            'keys',
            'markets',
            'social',
            'trade',
            'wallets',
         ]);

         const orders = defaultHandlerRegistry
            .getHandlers()
            .map(h => h.order ?? Number.MAX_SAFE_INTEGER);
         for (let i = 1; i < orders.length; i++) {
            expect(orders[i]).toBeGreaterThanOrEqual(orders[i - 1]);
         }
      });
   });

   describe('dispatchEventBatch', () => {
      it('runs matching handlers in order and supports multiple handlers per event', async () => {
         const calls: string[] = [];
         const registry = createHandlerRegistry();
         registry
            .registerPredicate({
               id: 'alpha:second',
               domain: 'alpha',
               order: 20,
               matches: e => e.eventType === 'SHARED',
               handle: async events => {
                  calls.push(`second:${events.length}`);
               },
            })
            .registerPredicate({
               id: 'alpha:first',
               domain: 'alpha',
               order: 10,
               matches: e => e.eventType === 'SHARED',
               handle: async events => {
                  calls.push(`first:${events.length}`);
               },
            });

         const result = await dispatchEventBatch(
            [makeEvent({ eventType: 'SHARED' })],
            registry
         );

         expect(calls).toEqual(['first:1', 'second:1']);
         expect(result.dispatchedHandlers).toEqual([
            'alpha:first',
            'alpha:second',
         ]);
         expect(result.matchedCount).toBe(1);
         expect(result.unknownCount).toBe(0);
         expect(mockLoggerWarn).not.toHaveBeenCalled();
      });

      it('counts and logs unknown events without failing the batch', async () => {
         const registry = createHandlerRegistry();
         registry.registerPredicate({
            id: 'known:only',
            domain: 'known',
            matches: e => e.eventType === 'KNOWN',
            handle: async () => undefined,
         });

         const result = await dispatchEventBatch(
            [
               makeEvent({ txHash: 'tx-1', eventType: 'KNOWN' }),
               makeEvent({ txHash: 'tx-2', eventType: 'MYSTERY_A' }),
               makeEvent({ txHash: 'tx-3', eventType: 'MYSTERY_A' }),
               makeEvent({ txHash: 'tx-4', eventType: 'MYSTERY_B' }),
            ],
            registry
         );

         expect(result.matchedCount).toBe(1);
         expect(result.unknownCount).toBe(3);
         expect(result.unknownByType).toEqual({
            MYSTERY_A: 2,
            MYSTERY_B: 1,
         });
         expect(mockLoggerWarn).toHaveBeenCalledWith(
            expect.objectContaining({
               type: 'indexer_unknown_events',
               unknownCount: 3,
               unknownByType: { MYSTERY_A: 2, MYSTERY_B: 1 },
               sampleEventIds: ['tx-2:0', 'tx-3:0', 'tx-4:0'],
            }),
            expect.any(String)
         );
      });

      it('propagates handler errors immediately', async () => {
         const afterHandler = jest.fn();
         const registry = createHandlerRegistry();
         registry
            .registerPredicate({
               id: 'err:boom',
               domain: 'err',
               order: 1,
               matches: () => true,
               handle: async () => {
                  throw new Error('handler exploded');
               },
            })
            .registerPredicate({
               id: 'err:after',
               domain: 'err',
               order: 2,
               matches: () => true,
               handle: afterHandler,
            });

         await expect(
            dispatchEventBatch([makeEvent()], registry)
         ).rejects.toThrow('handler exploded');
         expect(afterHandler).not.toHaveBeenCalled();
      });
   });

   describe('checkpointEventBatch', () => {
      it('computes a deterministic batch hash independent of input order', () => {
         const a = { txHash: 'tx-a', eventIndex: 0 };
         const b = { txHash: 'tx-b', eventIndex: 1 };

         expect(computePipelineBatchHash([a, b])).toBe(
            computePipelineBatchHash([b, a])
         );
      });

      it('marks expired swaps and advances the cursor to the max ledger', async () => {
         const result = await checkpointEventBatch([
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 50 }),
            makeEvent({ txHash: 'tx-1', eventIndex: 0, ledger: 50 }),
            makeEvent({ txHash: 'tx-2', eventIndex: 0, ledger: 75 }),
         ]);

         expect(mockMarkExpiredSwaps).toHaveBeenCalledTimes(1);
         expect(mockUpdateIndexedLedger).toHaveBeenCalledWith(
            75,
            '75-000',
            expect.any(String)
         );
         expect(result).toEqual({
            advanced: true,
            maxLedger: 75,
            cursor: '75-000',
            batchHash: expect.any(String),
         });
      });

      it('does not update IndexedLedger when no event has a numeric ledger', async () => {
         const result = await checkpointEventBatch([
            makeEvent({ ledger: undefined }),
         ]);

         expect(mockMarkExpiredSwaps).toHaveBeenCalledTimes(1);
         expect(mockUpdateIndexedLedger).not.toHaveBeenCalled();
         expect(result).toEqual({
            advanced: false,
            maxLedger: null,
            cursor: null,
            batchHash: null,
         });
      });
   });

   describe('runIndexerPipeline', () => {
      it('supports adding new event types through a registry without changing the core loop', async () => {
         const handled: IndexerChainEvent[] = [];
         const registry = createHandlerRegistry();
         registry.registerPredicate({
            id: 'custom:new-event',
            domain: 'custom',
            eventTypes: ['CUSTOM_CREATED'],
            matches: e => e.eventType === 'CUSTOM_CREATED',
            handle: async events => {
               handled.push(...events);
            },
         });

         const batch = [
            makeEvent({
               txHash: 'tx-custom-1',
               eventType: 'CUSTOM_CREATED',
               ledger: 400,
            }),
            makeEvent({
               txHash: 'tx-custom-1',
               eventType: 'CUSTOM_CREATED',
               ledger: 400,
            }),
            makeEvent({
               txHash: 'tx-unknown-1',
               eventType: 'UNHANDLED',
               ledger: 401,
            }),
         ];

         const firstRun = await runIndexerPipeline(batch, { registry });
         const secondRun = await runIndexerPipeline(batch, { registry });

         expect(handled).toHaveLength(2);
         expect(firstRun.decode.duplicateCount).toBe(1);
         expect(firstRun.dispatch.unknownCount).toBe(1);
         expect(firstRun.checkpoint).toEqual(secondRun.checkpoint);
         expect(firstRun.checkpoint.maxLedger).toBe(401);
         expect(mockUpdateIndexedLedger).toHaveBeenCalledTimes(2);
      });

      it('skips checkpoint when advanceCursor is false', async () => {
         const registry = createHandlerRegistry();
         const result = await runIndexerPipeline([makeEvent({ ledger: 999 })], {
            registry,
            advanceCursor: false,
         });

         expect(result.checkpoint.advanced).toBe(false);
         expect(mockUpdateIndexedLedger).not.toHaveBeenCalled();
      });

      it('does not advance checkpoint when a handler throws', async () => {
         const registry = createHandlerRegistry();
         registry.registerPredicate({
            id: 'fail:always',
            domain: 'fail',
            matches: () => true,
            handle: async () => {
               throw new Error('write failed');
            },
         });

         await expect(
            runIndexerPipeline([makeEvent({ ledger: 123 })], { registry })
         ).rejects.toThrow('write failed');
         expect(mockUpdateIndexedLedger).not.toHaveBeenCalled();
      });
   });
});
