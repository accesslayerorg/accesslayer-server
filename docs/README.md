# Documentation Index

This index lists every guide in `docs/`. Each topic has one guide.

Run `pnpm check:docs` to verify that all links and anchors work and that this
index lists every guide.

## Getting started

- [Local Development Setup](./local-development-setup.md) — fresh clone to verified local API server, database, migrations, seed, and troubleshooting.
- [Configuration Guide](./configuration.md) — environment variables, source precedence, validation, and startup summary.
- [Environment Variables Reference](./ENVIRONMENT_VARIABLES.md) — auto-generated reference for every server environment variable.
- [Local Seed and Fixture Guide](./contributor-seed.md) — seeded users, reset workflow, and example requests.
- [Release Checklist](./release-checklist.md) — pre-deploy checks for backend changes.
- [Contributing Guide](../CONTRIBUTING.md) — repository workflow, integration tests, and verification commands.

## API reference

- [API Endpoint Reference](./api-endpoints.md) — detailed endpoint contracts and payload examples.
- [API Route Inventory](./api-inventory.md) — grouped list of every HTTP endpoint.
- [API Versioning](./api-versioning.md) — version headers and schema versioning.
- [API Timeout Configuration](./api-timeouts.md) — timeout defaults and behavior.
- [Error Response Format](./error-response.md) — standard error envelope.
- [Error Code Registry](./ERROR_CODE_REGISTRY.md) — machine-readable API error codes.
- [Contract Error Catalog](./api/error-catalog.md) — Soroban contract error codes and decoding endpoints.
- [Health and Readiness Endpoints](./health-endpoints.md) — liveness, readiness, diagnostics, and indexer heartbeat contracts.
- [Request Body Size Limits](./body-size-limits.md) — per-route-group JSON body limits.
- [Rate Limiting](./rate-limiting.md) — global, per-endpoint, and per-wallet limits, Redis counters, and error responses.
- [List Response Helper](./list-response-helper.md) — shared list envelope and cursor helpers.
- [Boolean Query Parser](./boolean-query-parser.md) — search query parsing rules.
- [Creator Query Normalization](./api/creator-query-normalization.md) — lookup query parameter normalization.
- [Creator List Query Precedence](./api/creator-list-query-precedence.md) — how conflicting creator list filters resolve.
- [Creator Request Lifecycle](./creator-request-lifecycle.md) — public creator route flow.
- [Creator List Projection Constants](./creator-list-projection-constants.md) — shared projection field constants.
- [Creator Feed Empty Filters Test](./creator-feed-empty-filters-test.md) — integration test suite for empty creator feed responses.
- [Query Normalization Debug](./query-normalization-debug.md) — debug snapshots for query parsing and normalization.

## Feature guides

- [Account Data Export and Deletion](./api/account-data-export-and-deletion.md) — user data export and account removal APIs.
- [Admin DLQ and Impersonation](./admin-dlq-and-impersonation.md) — admin dead-letter queue and read-only impersonation.
- [Badge Minting](./badge-minting.md) — automatic key NFT badge triggers.
- [Contract Event Fixtures](./contract-event-fixtures.md) — pinned contract event fixtures and CI check.
- [Creator Verification](./api/creator-verification.md) — creator verification endpoints and review queue.
- [Governance Voting Weight and Tip Leaderboard](./api/governance-voting-weight-and-tip-leaderboard.md) — governance vote weight and tip leaderboard APIs.
- [Invoice Protocol](./invoice-protocol.md) — invoice endpoints, contract configuration, and worker integration.
- [Key LP Rewards](./api/key-lp-rewards.md) — key liquidity provider reward APIs.
- [Marketplace Concentration](./api/marketplace-concentration.md) — marketplace concentration metrics.
- [Merkle Airdrops](./api/merkle-airdrops.md) — merkle airdrop claiming and admin APIs.
- [Partitioning](./partitioning.md) — table partition maintenance and retention.
- [Protocol-Owned Liquidity](./api/protocol-owned-liquidity.md) — protocol-owned liquidity APIs.
- [Referrals API](./referrals-api.md) — referral registration and tracking APIs.
- [Referral Tiers](./referral-tiers.md) — referral tier thresholds and history.
- [Referral Earnings](./referral-earnings.md) — referral reward earnings and summaries.
- [Scheduled Transfers](./api/scheduled-transfers.md) — scheduled wallet transfer APIs.
- [Sitemap](./sitemap.md) — sitemap and robots.txt behavior.
- [Social Metadata Sync](./social-metadata-sync.md) — indexing `SocialMetadataUpdated` events into the read model.
- [Soroban Contract Service](./soroban-contract-service.md) — centralised contract submission, retries, tracking, and events.
- [Stellar Signature Format](./stellar-signature-format.md) — signed request payload format.
- [Support Tickets](./api/support-tickets.md) — support ticket and attachment APIs.
- [Webhooks](./webhooks.md) — trade webhook payloads, retries, and delivery behavior.

## Data, migrations, and architecture

- [Database Migrations](./migrations.md) — naming, CI safety rules, expand/migrate/contract, rollback, and irreversible changes.
- [Prisma Data Model Reference](./architecture/data-model.md) — generated schema reference.
- [Creator Data Model Reference](./architecture/creator-data-model.md) — creator fields and constraints.
- [Backend Domain Model and Endpoint Boundaries](./architecture/domain-boundaries.md) — module boundaries and endpoint ownership.
- [Ownership Read Model](./architecture/ownership-read-model.md) — ownership snapshot read model.
- [Route Error Mapping](./architecture/route-error-mapping.md) — mapping service errors to HTTP responses.
- [Adding a New Creator Route](./architecture/adding-new-creator-route.md) — route, controller, cache, and test checklist.
- [Read-Model Rebuild](./read-model-rebuild.md) — rebuilding derived read models.
- [Template Scaffolding](./TEMPLATE_SCAFFOLDING.md) — template-era scaffolding notes.

## Indexer

- [Indexer Architecture](./indexer/ARCHITECTURE.md) — external worker pipeline overview.
- [Pipeline Reference](./indexer/PIPELINE_REFERENCE.md) — event processing stages and dispatch.
- [Contributor Expectations](./indexer/CONTRIBUTOR_EXPECTATIONS.md) — indexer contribution rules.
- [Event Processing](./indexer/EVENT_PROCESSING.md) — event handling details.
- [Dead-Letter Queue Workflow](./indexer/DLQ_WORKFLOW.md) — failed event handling and replay.
- [Feature Flags](./indexer/FEATURE_FLAGS.md) — indexer feature flags.
- [Backfill](./indexer/BACKFILL.md) — backfill runbook.
- [Recovery](./indexer/RECOVERY.md) — recovery procedures.
- [Retry Backoff](./indexer/RETRY_BACKOFF.md) — retry and backoff behavior.
- [Price Alerts](./indexer/PRICE_ALERTS.md) — price movement detection and alerts.
- [Ownership Snapshot Cleanup](./indexer/ownership-snapshot-cleanup.md) — cleanup job scaffold and configuration.

## Operations, security, and open source

- [Logging and PII Scrubbing](./logging-pii-scrubbing.md) — log redaction rules and review checklist.
- [Supply Chain Security](./security/supply-chain.md) — dependency and supply-chain checks.
- [Open-Source Issue Backlog](./open-source/issue-backlog.md) — scoped backlog for contributors.
- [Runbooks](./runbooks/README.md) — operational runbooks index.
- [API Errors Runbook](./runbooks/api-errors.md) — API error investigation.
- [API Latency Runbook](./runbooks/api-latency.md) — API latency investigation.
- [Indexer Lag Runbook](./runbooks/indexer-lag.md) — indexer lag investigation.
- [Queue Backlog Runbook](./runbooks/queue-backlog.md) — queue backlog investigation.
- [RPC Pool Runbook](./runbooks/rpc-pool.md) — RPC pool investigation.
- [Worker Failures Runbook](./runbooks/worker-failures.md) — worker failure investigation.
- [Unused Exports Report](./unused-exports-report.md) — unused exports reporting.
- [Test Typecheck](./TEST_TYPECHECK.md) — test typecheck notes.
