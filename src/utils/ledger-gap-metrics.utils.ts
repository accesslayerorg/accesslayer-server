export type LedgerGapCheckStatus = 'ok' | 'gap' | 'unknown';

export interface LedgerGapObservation {
   gapSize: number | null;
   networkHead: number | null;
   lastProcessed: number | null;
   checkedAt: string;
}

let checksTotal = 0;
let gapsDetectedTotal = 0;
let unknownChecksTotal = 0;
let lastStatus: LedgerGapCheckStatus | 'never' = 'never';
let lastGapSize: number | null = null;
let lastNetworkHead: number | null = null;
let lastProcessedLedger: number | null = null;
let lastCheckedAt: string | null = null;

export function recordLedgerGapResult(
   status: LedgerGapCheckStatus,
   observation: LedgerGapObservation
): void {
   checksTotal += 1;
   if (status === 'gap') {
      gapsDetectedTotal += 1;
   }
   if (status === 'unknown') {
      unknownChecksTotal += 1;
   }

   lastStatus = status;
   lastGapSize = observation.gapSize;
   lastNetworkHead = observation.networkHead;
   lastProcessedLedger = observation.lastProcessed;
   lastCheckedAt = observation.checkedAt;
}

export function getLedgerGapMetrics() {
   return {
      indexer_ledger_gap_checks_total: checksTotal,
      indexer_ledger_gap_detected_total: gapsDetectedTotal,
      indexer_ledger_gap_unknown_total: unknownChecksTotal,
      indexer_ledger_gap_last_status: lastStatus,
      indexer_ledger_gap_last_size: lastGapSize,
      indexer_ledger_gap_last_network_head: lastNetworkHead,
      indexer_ledger_gap_last_processed_ledger: lastProcessedLedger,
      indexer_ledger_gap_last_checked_at: lastCheckedAt,
   };
}

export function resetLedgerGapMetrics(): void {
   checksTotal = 0;
   gapsDetectedTotal = 0;
   unknownChecksTotal = 0;
   lastStatus = 'never';
   lastGapSize = null;
   lastNetworkHead = null;
   lastProcessedLedger = null;
   lastCheckedAt = null;
}
