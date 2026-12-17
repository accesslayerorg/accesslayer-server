import { createHash } from 'crypto';
import { prisma } from '../../../utils/prisma.utils';
import { dedupeChainEvents } from '../../../utils/indexer-dedupe.utils';
import { IndexerChainEvent } from '../../../utils/indexer-event-processor.utils';
import { markExpiredSwaps } from '../atomic-swap-indexer.service';
import { updateIndexedLedger } from '../ledger-gap-detection.service';
import { CheckpointStageResult } from './types';

export function computeBatchHash(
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

export interface CheckpointStageOptions {
   /**
    * Whether to advance the shared ledger cursor (`IndexedLedger`, id=1).
    * Defaults to `true`.
    */
   advanceCursor?: boolean;
   /** Optional timestamp override for swap expiry (defaults to `new Date()`). */
   now?: Date;
}

/**
 * Checkpoint stage: marks expired swaps and advances the shared ledger cursor
 * (`IndexedLedger`, id=1) to the highest ledger in the processed batch.
 *
 * Must only run after all dispatch handlers succeed so failed batches are
 * redelivered without gaps.
 */
export async function runCheckpointStage(
   events: IndexerChainEvent[],
   options: CheckpointStageOptions = {}
): Promise<CheckpointStageResult> {
   const { advanceCursor = true, now = new Date() } = options;

   if (!advanceCursor) {
      return {
         advanced: false,
         maxLedger: null,
         cursor: null,
         batchHash: null,
      };
   }

   await markExpiredSwaps(prisma, now);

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
   const batchHash = computeBatchHash(uniqueEvents);
   const cursor = `${maxLedger}-000`;
   await updateIndexedLedger(maxLedger, cursor, batchHash);

   return {
      advanced: true,
      maxLedger,
      cursor,
      batchHash,
   };
}
