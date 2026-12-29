import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { envConfig } from '../../config';
import { getLatestLedger } from '../../clients/soroban.client';
import {
   recordLedgerGapResult,
   type LedgerGapCheckStatus,
} from '../../utils/ledger-gap-metrics.utils';

const DEFAULT_LEDGER_GAP_THRESHOLD_LEDGERS = 50;

export type LedgerGapStatus = LedgerGapCheckStatus;

export interface LedgerGap {
   status: LedgerGapStatus;
   detected: boolean;
   lastProcessed: number;
   currentNetworkHead: number | null;
   gapSize: number | null;
   gapRange: { start: number; end: number } | null;
   thresholdLedgers: number;
   checkedAt: string;
   error?: string;
}

let lastLedgerGapResult: LedgerGap | null = null;

/** Returns the most recent gap detection result, if one has run. */
export function getLastLedgerGapResult(): LedgerGap | null {
   return lastLedgerGapResult;
}

/** Clears the stored result. Intended for tests. */
export function resetLastLedgerGapResult(): void {
   lastLedgerGapResult = null;
}

function getLedgerGapThresholdLedgers(): number {
   return (
      envConfig.INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS ??
      DEFAULT_LEDGER_GAP_THRESHOLD_LEDGERS
   );
}

function rememberLedgerGapResult(result: LedgerGap): LedgerGap {
   lastLedgerGapResult = result;
   recordLedgerGapResult(result.status, {
      gapSize: result.gapSize,
      networkHead: result.currentNetworkHead,
      lastProcessed: result.lastProcessed,
      checkedAt: result.checkedAt,
   });
   return result;
}

/**
 * Reads the latest ledger sequence from the Soroban RPC client.
 * Throws when the RPC call fails, times out, or returns no sequence.
 */
async function fetchStellarNetworkHead(): Promise<number> {
   const { sequence } = await getLatestLedger();
   if (
      typeof sequence !== 'number' ||
      !Number.isFinite(sequence) ||
      sequence <= 0
   ) {
      throw new Error(
         'Soroban RPC getLatestLedger returned no ledger sequence'
      );
   }
   return sequence;
}

/**
 * Checks for gaps in the processed ledger sequence.
 *
 * - Compares the last processed ledger against the current network head.
 * - Logs a structured warning when a gap exceeds the configured threshold.
 * - Reports an unknown result, without throwing, when the RPC call fails.
 * - Called on indexer startup and periodically during operation.
 *
 * @returns Gap detection result with range details.
 */
export async function detectLedgerGap(): Promise<LedgerGap> {
   try {
      const indexedLedger = await prisma.indexedLedger.findFirst({
         orderBy: { updatedAt: 'desc' },
      });

      const thresholdLedgers = getLedgerGapThresholdLedgers();
      const checkedAt = new Date().toISOString();

      if (!indexedLedger) {
         logger.warn('No indexed ledger record found — indexer has never run');
         const result: LedgerGap = {
            status: 'unknown',
            detected: false,
            lastProcessed: 0,
            currentNetworkHead: null,
            gapSize: null,
            gapRange: null,
            thresholdLedgers,
            checkedAt,
         };
         lastLedgerGapResult = result;
         return result;
      }

      let networkHead: number;
      try {
         networkHead = await fetchStellarNetworkHead();
      } catch (err) {
         const errorMessage = err instanceof Error ? err.message : String(err);
         logger.warn(
            {
               event: 'ledger_gap_detection_unknown',
               last_processed_ledger: indexedLedger.ledger,
               error: errorMessage,
               detected_at: checkedAt,
            },
            `Ledger gap unknown: failed to read network head (${errorMessage})`
         );

         return rememberLedgerGapResult({
            status: 'unknown',
            detected: false,
            lastProcessed: indexedLedger.ledger,
            currentNetworkHead: null,
            gapSize: null,
            gapRange: null,
            thresholdLedgers,
            checkedAt,
            error: errorMessage,
         });
      }

      const gapSize = Math.max(0, networkHead - indexedLedger.ledger);

      if (gapSize > thresholdLedgers) {
         logger.warn(
            {
               event: 'ledger_gap_detected',
               latest_processed_ledger: indexedLedger.ledger,
               latest_network_ledger: networkHead,
               gap: gapSize,
               threshold_ledgers: thresholdLedgers,
               detected_at: checkedAt,
            },
            `Indexer is behind by ${gapSize} ledgers (${indexedLedger.ledger} → ${networkHead})`
         );

         return rememberLedgerGapResult({
            status: 'gap',
            detected: true,
            lastProcessed: indexedLedger.ledger,
            currentNetworkHead: networkHead,
            gapSize,
            gapRange: {
               start: indexedLedger.ledger + 1,
               end: networkHead,
            },
            thresholdLedgers,
            checkedAt,
         });
      }

      return rememberLedgerGapResult({
         status: 'ok',
         detected: false,
         lastProcessed: indexedLedger.ledger,
         currentNetworkHead: networkHead,
         gapSize,
         gapRange: null,
         thresholdLedgers,
         checkedAt,
      });
   } catch (err) {
      logger.error({ err }, 'Failed to detect ledger gap');
      throw err;
   }
}

/**
 * Tracks the highest contiguously processed ledger.
 * Called by the indexer after successfully processing a batch.
 *
 * @param ledger - The ledger sequence number just processed.
 * @param cursor - The opaque cursor for resumption.
 * @param batchHash - Optional SHA-256 hash of the batch identifiers for log correlation.
 */
export async function updateIndexedLedger(
   ledger: number,
   cursor: string,
   batchHash?: string
): Promise<void> {
   try {
      await prisma.indexedLedger.upsert({
         where: { id: 1 },
         create: {
            id: 1,
            ledger,
            cursor,
         },
         update: {
            ledger,
            cursor,
         },
      });
   } catch (err) {
      logger.warn(
         {
            batch_hash: batchHash ?? null,
            error_reason: err instanceof Error ? err.message : String(err),
            failed_at: new Date().toISOString(),
            ledger,
         },
         'Indexer checkpoint write failed'
      );
   }
}
