import { prisma } from '../../utils/prisma.utils';
import { logger } from '../../utils/logger.utils';
import { envConfig } from '../../config';
import { getLatestLedger } from '../../clients/soroban.client';
import { withRpcTimeout } from '../../utils/rpc-timeout.utils';
import {
   recordLedgerGapCheck,
   type LedgerGapOutcome,
} from '../../utils/ledger-gap-metrics.utils';

export type LedgerGapStatus = LedgerGapOutcome;

export interface LedgerGap {
   /** True only when a real, readable gap exceeds the configured threshold. */
   detected: boolean;
   status: LedgerGapStatus;
   lastProcessed: number;
   /** Network head from the Soroban RPC endpoint, or null when unknown. */
   currentNetworkHead: number | null;
   /** networkHead - lastProcessed, or null when the head could not be read. */
   gapSize: number | null;
   gapRange: { start: number; end: number } | null;
   /** Threshold in ledgers that was applied for this check. */
   threshold: number;
   /** Failure reason when the network head could not be read. */
   error?: string;
}

/** Reads the current network head ledger sequence. Injected in tests. */
export type NetworkHeadFetcher = () => Promise<number>;

export interface DetectLedgerGapOptions {
   /** Override the RPC-backed head reader. */
   fetchNetworkHead?: NetworkHeadFetcher;
   /** Override `INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS`. */
   threshold?: number;
}

/**
 * Reads the real Stellar network head via the Soroban RPC `getLatestLedger`
 * method. The call is bounded by `INDEXER_LEDGER_GAP_RPC_TIMEOUT_MS` so a
 * hung RPC endpoint cannot stall the indexer.
 *
 * @throws {RpcTimeoutError} when the RPC call exceeds the configured timeout.
 * @throws {Error} when the RPC returns no usable ledger sequence.
 */
export async function fetchStellarNetworkHead(): Promise<number> {
   const { sequence } = await withRpcTimeout(
      'getLatestLedger',
      () => getLatestLedger(),
      envConfig.INDEXER_LEDGER_GAP_RPC_TIMEOUT_MS
   );

   if (
      typeof sequence !== 'number' ||
      !Number.isInteger(sequence) ||
      sequence <= 0
   ) {
      throw new Error(
         'Soroban RPC getLatestLedger returned no valid ledger sequence'
      );
   }

   return sequence;
}

/**
 * Checks for gaps in the processed ledger sequence.
 *
 * - Compares the last processed ledger against the current network head.
 * - Logs a structured warning when a gap exceeds the configured threshold.
 * - Records the outcome in the in-process gap metrics.
 * - Never throws when the network head is unavailable: the result is reported
 *   as `unknown` so a lagging indexer is not mistaken for a healthy one.
 * - Called on indexer startup and periodically during operation.
 *
 * @returns Gap detection result with range details.
 */
export async function detectLedgerGap(
   options: DetectLedgerGapOptions = {}
): Promise<LedgerGap> {
   const threshold =
      options.threshold ?? envConfig.INDEXER_LEDGER_GAP_THRESHOLD_LEDGERS;
   const fetchNetworkHead = options.fetchNetworkHead ?? fetchStellarNetworkHead;

   const indexedLedger = await prisma.indexedLedger
      .findFirst({
         orderBy: { updatedAt: 'desc' },
      })
      .catch((err: unknown) => {
         logger.error({ err }, 'Failed to detect ledger gap');
         throw err;
      });

   if (!indexedLedger) {
      logger.warn('No indexed ledger record found — indexer has never run');

      const neverRun: LedgerGap = {
         detected: false,
         status: 'unknown',
         lastProcessed: 0,
         currentNetworkHead: null,
         gapSize: null,
         gapRange: null,
         threshold,
         error: 'No indexed ledger checkpoint',
      };
      recordLedgerGapCheck(neverRun);

      return neverRun;
   }

   let networkHead: number;
   try {
      networkHead = await fetchNetworkHead();
   } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);

      logger.error(
         {
            latest_processed_ledger: indexedLedger.ledger,
            error_reason: reason,
            detected_at: new Date().toISOString(),
         },
         'Ledger gap unknown — could not read the Stellar network head'
      );

      const unknown: LedgerGap = {
         detected: false,
         status: 'unknown',
         lastProcessed: indexedLedger.ledger,
         currentNetworkHead: null,
         gapSize: null,
         gapRange: null,
         threshold,
         error: reason,
      };
      recordLedgerGapCheck(unknown);

      return unknown;
   }

   const gapSize = networkHead - indexedLedger.ledger;

   if (gapSize > threshold) {
      logger.warn(
         {
            latest_processed_ledger: indexedLedger.ledger,
            latest_network_ledger: networkHead,
            gap: gapSize,
            threshold,
            detected_at: new Date().toISOString(),
         },
         `Indexer is behind by ${gapSize} ledgers (${indexedLedger.ledger} → ${networkHead})`
      );

      const lagging: LedgerGap = {
         detected: true,
         status: 'gap',
         lastProcessed: indexedLedger.ledger,
         currentNetworkHead: networkHead,
         gapSize,
         gapRange: {
            start: indexedLedger.ledger + 1,
            end: networkHead,
         },
         threshold,
      };
      recordLedgerGapCheck(lagging);

      return lagging;
   }

   const inSync: LedgerGap = {
      detected: false,
      status: 'no_gap',
      lastProcessed: indexedLedger.ledger,
      currentNetworkHead: networkHead,
      gapSize,
      gapRange: null,
      threshold,
   };
   recordLedgerGapCheck(inSync);

   return inSync;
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
