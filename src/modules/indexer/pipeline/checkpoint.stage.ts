import { createHash } from 'crypto';
import { prisma } from '../../../utils/prisma.utils';
import { dedupeChainEvents } from '../../../utils/indexer-dedupe.utils';
import type { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { updateIndexedLedger } from '../ledger-gap-detection.service';
import { markExpiredSwaps } from '../atomic-swap-indexer.service';
import type { CheckpointStageResult } from './types';

/**
 * Computes a deterministic short SHA-256 fingerprint over the deduplicated
 * `(txHash, eventIndex)` identifiers in a batch.
 */
export function computePipelineBatchHash(
   events: Array<{ txHash: string; eventIndex: number }>
): string {
   const identifiers = events
      .map(e => `${e.txHash}:${e.eventIndex}`)
      .sort()
      .join('|');
   return createHash('sha256')
      .update(identifiers, 'utf8')
      .digest('hex')
      .slice(0, 16);
}

/**
 * Checkpoint stage: marks expired atomic swaps and advances the shared
 * `IndexedLedger` cursor (id=1) to the highest ledger sequence in the batch.
 *
 * The cursor only moves forward once every preceding stage has succeeded.
 */
export async function checkpointEventBatch(
   events: IndexerChainEvent[]
): Promise<CheckpointStageResult> {
   await markExpiredSwaps(prisma, new Date());

   const uniqueEvents = dedupeChainEvents(events);

   const processedLedgers = uniqueEvents
      .map(e => e.ledger)
      .filter((l): l is number => typeof l === 'number');

   if (processedLedgers.length === 0) {
      return {
         advanced: false,
         maxLedger: null,
         cursor: null,
         batchHash: null,
      };
   }

   const maxLedger = Math.max(...processedLedgers);
   const batchHash = computePipelineBatchHash(uniqueEvents);
   const cursor = `${maxLedger}-000`;
   await updateIndexedLedger(maxLedger, cursor, batchHash);

   return {
      advanced: true,
      maxLedger,
      cursor,
      batchHash,
   };
}
