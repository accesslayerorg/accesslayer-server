# Runbook: Worker Failures & Scrape Down (`OrderKeeperStalled`, `RetentionWorkerStalled`, `MetricsScrapeDown`)

## Threshold Justification

- `OrderKeeperStalled`: no fills recorded in 15m while `orders` pending queue is non-empty indicates a stuck keeper loop.
- `RetentionWorkerStalled`: zero rows deleted in 24h indicates the scheduled retention job stopped running or failed silently.
- `MetricsScrapeDown`: target unreachable at `/api/v1/metrics` for 2m indicates process crash, OOM, or network partition.

## Impact

Limit orders fail to execute, database tables grow unbounded, or monitoring goes blind.

## Triage & Diagnostics

1. Check process health (`GET /api/v1/health`, container restarts, OOM events).
2. Inspect `GET /api/v1/metrics/order-keeper` and `GET /api/v1/metrics/retention`.
3. Check distributed worker locks (Redis) for orphaned locks and worker startup logs.

## Remediation

- Restart crashed instances and verify startup config summary logged cleanly.
- Release stuck distributed job locks only after verifying no live instance holds them.
- Verify database permissions and disk space for retention failures.

## Escalation

Page primary on-call immediately for `MetricsScrapeDown` or `OrderKeeperStalled`.
