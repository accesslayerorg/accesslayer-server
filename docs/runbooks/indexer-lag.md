# Runbook: Indexer Lag & Gaps (`IndexerLedgerLagHigh`, `IndexerLedgerGapDetected`)

## Threshold Justification

`indexer_ledger_gap_last_size > 100` for `5m` matches `SYNC_LAG_DEGRADATION_THRESHOLD = 100` in `src/modules/health/health.controllers.ts`. Any gap event triggers a warning via `IndexerLedgerGapDetected`.

## Impact

Off-chain read models (balances, trades, prices, content-access fallbacks) become stale relative to Stellar ledger state.

## Triage & Diagnostics

1. Check `GET /api/v1/health/indexer` and `GET /api/v1/metrics/ledger-gap`.
2. Verify Soroban RPC pool status via `GET /api/v1/metrics/rpc-pool`.
3. Inspect queue depth and DLQ items (`GET /api/v1/metrics/queues`).
4. Check indexer logs for `reorg`, `gap`, or `simulateTransaction` failures.

## Remediation

- Follow [rpc-pool.md](./rpc-pool.md) if upstream RPC is lagging or ejecting endpoints.
- Follow [queue-backlog.md](./queue-backlog.md) if event ingestion is backed up.
- Run a targeted backfill with `scripts/backfill.ts` (see `docs/indexer/BACKFILL.md`) to close confirmed sequence gaps.

## Escalation

Escalate to protocol/indexer maintainer if lag keeps growing for more than 15 minutes after RPC recovery.
