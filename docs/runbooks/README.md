# Server Alert Runbooks

These runbooks back the version-controlled Prometheus alert rules in
[accesslayer.rules.yml](../../ops/alerts/accesslayer.rules.yml).

| Alert Group                                                                                                    | Runbook                                    | Baseline Source                                                                      |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `ApiHighErrorRate`                                                                                             | [api-errors.md](./api-errors.md)           | `loadtest/smoke.js`, `loadtest/soak.js` (`< 1%` failed)                              |
| `ApiReadLatencyHigh`, `ApiWriteLatencyHigh`, `ApiSearchLatencyHigh`                                            | [api-latency.md](./api-latency.md)         | `loadtest/smoke.js`, `loadtest/soak.js` (`300ms` / `600ms` / `400ms` p95)            |
| `IndexerLedgerLagHigh`, `IndexerLedgerGapDetected`                                                             | [indexer-lag.md](./indexer-lag.md)         | `SYNC_LAG_DEGRADATION_THRESHOLD = 100` in `src/modules/health/health.controllers.ts` |
| `RpcAllEndpointsDown`, `RpcEndpointLatencyHigh`, `RpcFailoverSpike`                                            | [rpc-pool.md](./rpc-pool.md)               | `src/utils/rpc-pool-metrics.utils.ts`                                                |
| `QueuePendingWarning`, `QueuePendingCritical`, `QueueFailedWarning`, `QueueFailedCritical`, `QueueDlqNonEmpty` | [queue-backlog.md](./queue-backlog.md)     | `src/utils/queue-metrics.utils.ts`                                                   |
| `OrderKeeperStalled`, `RetentionWorkerStalled`, `MetricsScrapeDown`                                            | [worker-failures.md](./worker-failures.md) | `src/modules/metrics/metrics.controllers.ts`                                         |

## Metric Sources & Known Gaps

- Exported directly in Prometheus format at `GET /api/v1/metrics`: `accesslayer_queue_depth`, `accesslayer_keeper_fills_total`, `accesslayer_retention_rows_deleted_total`, `rpc_endpoint_up`, `rpc_endpoint_latency_seconds`, `rpc_failovers_total`.
- Exported as JSON at `GET /api/v1/metrics/ledger-gap` (not yet emitted on `/api/v1/metrics` Prometheus text output): `indexer_ledger_gap_last_size`, `indexer_ledger_gap_detected_total`.
- Expected from ingress/reverse-proxy or future HTTP middleware instrumentation (not currently emitted by `src/`): `http_requests_total`, `http_request_duration_seconds_bucket`.

## Validation

```bash
node scripts/validate-alert-rules.mjs
# When promtool is installed:
promtool check rules ops/alerts/accesslayer.rules.yml
promtool test rules ops/alerts/accesslayer.rules.test.yml
```
