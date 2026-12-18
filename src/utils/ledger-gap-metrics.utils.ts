// src/utils/ledger-gap-metrics.utils.ts
// In-process metrics for indexer ledger gap detection (#1466).
//
// Gap detection runs on the indexer hot path, so the counters are plain
// module-level numbers rather than a metrics client. The last check is kept
// verbatim so the indexer health route can report what the most recent probe
// observed without re-querying the database or the RPC endpoint.

export type LedgerGapOutcome = 'gap' | 'no_gap' | 'unknown';

export interface LedgerGapCheck {
   /** Outcome of the probe: a real gap, no gap, or an unreadable network head. */
   status: LedgerGapOutcome;
   /** Highest ledger the indexer has durably processed. */
   lastProcessed: number;
   /** Network head reported by the RPC endpoint, or null when unknown. */
   currentNetworkHead: number | null;
   /** networkHead - lastProcessed, or null when unknown. */
   gapSize: number | null;
   /** Threshold (in ledgers) applied when this check ran. */
   threshold: number;
   /** Failure reason when the head could not be read. */
   error?: string;
}

export interface LedgerGapSnapshot extends LedgerGapCheck {
   /** ISO-8601 timestamp of when the check ran. */
   checkedAt: string;
}

type LedgerGapCounters = Record<LedgerGapOutcome, number>;

const initialCounters = (): LedgerGapCounters => ({
   gap: 0,
   no_gap: 0,
   unknown: 0,
});

let counters: LedgerGapCounters = initialCounters();
let lastCheck: LedgerGapSnapshot | null = null;

/**
 * Record the outcome of a gap-detection probe.
 *
 * @param check - Result of the probe.
 * @param now - Clock override, primarily for tests.
 * @returns The stored snapshot, including the check timestamp.
 */
export function recordLedgerGapCheck(
   check: LedgerGapCheck,
   now: Date = new Date()
): LedgerGapSnapshot {
   const snapshot: LedgerGapSnapshot = {
      ...check,
      checkedAt: now.toISOString(),
   };

   counters = {
      ...counters,
      [check.status]: counters[check.status] + 1,
   };
   lastCheck = snapshot;

   return snapshot;
}

/**
 * Counters plus the last observed reading, for JSON consumers.
 *
 * `last_check` is null when gap detection has never run.
 */
export function getLedgerGapMetrics(): {
   ledger_gap_checks_total: LedgerGapCounters;
   ledger_gap_ledgers: number | null;
   ledger_gap_threshold_ledgers: number | null;
   last_check: LedgerGapSnapshot | null;
} {
   return {
      ledger_gap_checks_total: { ...counters },
      ledger_gap_ledgers: lastCheck?.gapSize ?? null,
      ledger_gap_threshold_ledgers: lastCheck?.threshold ?? null,
      last_check: lastCheck,
   };
}

/** Reset all counters and the last check. Intended for tests. */
export function resetLedgerGapMetrics(): void {
   counters = initialCounters();
   lastCheck = null;
}

/**
 * Prometheus exposition text for the ledger gap metrics.
 *
 * Gauges are omitted entirely until a probe has run, so a scrape never reports
 * a gap of 0 for an indexer whose head has never been read.
 */
export function toPrometheusMetrics(): string {
   const lines: string[] = [
      '# HELP indexer_ledger_gap_checks_total Gap detection probes by outcome.',
      '# TYPE indexer_ledger_gap_checks_total counter',
      ...(Object.entries(counters) as [LedgerGapOutcome, number][]).map(
         ([status, value]) =>
            `indexer_ledger_gap_checks_total{status="${status}"} ${value}`
      ),
   ];

   if (lastCheck) {
      if (lastCheck.gapSize !== null) {
         lines.push(
            '# HELP indexer_ledger_gap_ledgers Ledgers between the indexer checkpoint and the network head.',
            '# TYPE indexer_ledger_gap_ledgers gauge',
            `indexer_ledger_gap_ledgers ${lastCheck.gapSize}`
         );
      }

      lines.push(
         '# HELP indexer_ledger_gap_threshold_ledgers Gap size at which the indexer is reported as lagging.',
         '# TYPE indexer_ledger_gap_threshold_ledgers gauge',
         `indexer_ledger_gap_threshold_ledgers ${lastCheck.threshold}`
      );
   }

   return `${lines.join('\n')}\n`;
}
