# Pagination and Query Limits

Policy, defaults, batching conventions, and intentional exceptions for bounding database reads (#1423).

## Shared Constants and Helpers

All list endpoints and background scans use the central definitions in:

- [src/constants/pagination.constants.ts](../src/constants/pagination.constants.ts)
   - `DEFAULT_PAGE_SIZE = 20`
   - `MIN_PAGE_SIZE = 1`
   - `MAX_PAGE_SIZE = 100`
   - `DEFAULT_JOB_BATCH_SIZE = 200`
   - `MAX_JOB_BATCH_SIZE = 1000`
- [src/utils/pagination.utils.ts](../src/utils/pagination.utils.ts)
   - `clampPageSize(rawLimit, defaultSize, maxSize)` — clamps oversized or invalid `limit` values into `[MIN_PAGE_SIZE, maxSize]` in `O(1)` time and space.
   - `paginateQuery(query, { cursor, limit }, getCursor)` — cursor pagination fetching `limit + 1` rows to detect `hasMore` without a `COUNT(*)`.
   - `buildPaginatedResponse(items, limit, cursorFn)` — consistent `{ items, has_more, next_cursor }` envelope.

## Rules

1. **HTTP API list endpoints** must enforce `limit <= MAX_PAGE_SIZE` (100) via Zod schema validation/transform or `clampPageSize()`.
2. **Large or append-only collections** (audit logs, email queue, trades, events, activity feeds) should use cursor pagination (`cursor` + `skip: 1` + `take: limit + 1`) rather than unbounded offsets.
3. **Background jobs and workers** must iterate over tables in bounded cursor-paginated batches (`DEFAULT_JOB_BATCH_SIZE` = 200, capped at `MAX_JOB_BATCH_SIZE` = 1000).
4. **In-flight job updates completed for #1423**:
   - `src/jobs/detect-price-movements.job.ts`
   - `src/jobs/twap-computation.job.ts`
   - `src/jobs/health-monitor.worker.ts`
   - `src/jobs/key-balance-sync.worker.ts`
   - `src/jobs/liquidation-keeper.job.ts`
   - `src/workers/hourly-aggregator.worker.ts`
   - `src/workers/order-keeper.worker.ts`
   - `src/workers/order-matcher.worker.ts`
   - `src/modules/status/status.service.ts` (`getIncidents` and `get30DayUptimeHistory`)
   - `src/modules/admin/oracle-callers.service.ts`, `timelock.service.ts`
   - `src/modules/email/email-queue.service.ts`

## CI Guard

`scripts/check-unbounded-queries.mjs` runs in CI via `pnpm check:queries`.

- It scans all production TypeScript files under `src/` for Prisma `.findMany(...)` calls lacking `take` (or `paginateQuery`).
- Historical legacy calls are ratcheted in `scripts/unbounded-queries-baseline.json` so **no new unbounded read** can merge.
- As existing endpoints are converted to bounded queries, rerun:
   ```bash
   node scripts/check-unbounded-queries.mjs --update-baseline
   ```

## Documented Intentional Exceptions

To mark a genuinely bounded-by-domain query (for example, a query filtered by a small fixed unique set of IDs or a single-tenant config table of `< 10` rows), place a comment directly above the call:

```ts
// pagination-exempt: filtered to at most 10 caller-supplied IDs
const rows = await prisma.model.findMany({ where: { id: { in: ids } } });
```

Valid exception categories:

- **Static/small lookup tables** with a strict domain cardinality bound (e.g., protocol payment assets, feature flags).
- **Pre-bounded `IN (...)` lookups** where the input array is already capped by a paginated parent query or schema `.max(...)` constraint (still prefer adding explicit `take` where straightforward).
- **Explicit export/streaming endpoints** guarded by admin auth, rate limits, and size caps.
