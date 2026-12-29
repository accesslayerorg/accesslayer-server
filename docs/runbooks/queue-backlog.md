# Runbook: Queue Backlog & DLQ (`QueuePending*`, `QueueFailed*`, `QueueDlqNonEmpty`)

## Threshold Justification

Directly aligned with `src/utils/queue-metrics.utils.ts`:

- `pending > 500` warning, `pending > 2000` critical
- `failed > 50` warning, `failed > 200` critical
- `dlq > 0` warning

## Impact

Delayed event indexing, webhook deliveries, or order processing; DLQ items represent dropped/poisoned events requiring manual replay.

## Triage & Diagnostics

1. Inspect `GET /api/v1/metrics/queues` to identify the affected `queue` and `state`.
2. Check worker logs for repeated exceptions, schema validation rejections, or DB timeouts.
3. Inspect DLQ entries via admin DLQ endpoints (`docs/indexer/DLQ_WORKFLOW.md`).

## Remediation

- Fix underlying DB/Redis/RPC degradation before replaying failed jobs.
- Quarantine poison messages causing retry loops.
- Replay recoverable DLQ items in controlled batches once root cause is fixed.

## Escalation

Escalate immediately for `QueuePendingCritical` or `QueueFailedCritical` if backlog does not drain within 15 minutes.
