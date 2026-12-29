# Documentation Index

This index lists every guide in `docs/`. Machine-readable API specifications are generated separately: [openapi.json](./openapi.json) is produced by `pnpm docs:generate` and [../error-catalog.json](../error-catalog.json) by the error-catalog builder.

Each topic has one guide. When you add or rename a guide, update this index and run `pnpm check:docs`.

## Getting started

- [Local development setup](./local-development-setup.md) — fresh clone to a verified local server, database, and seed.
- [Local seed and fixture guide](./contributor-seed.md) — deterministic seed accounts and example requests.
- [Configuration guide](./configuration.md) — environment variables, defaults, validation, and precedence.
- [Environment variables reference](./ENVIRONMENT_VARIABLES.md) — complete variable list.
- [Strict test type checking](./TEST_TYPECHECK.md) — running `tsc` over tests.
- [Template scaffolding](./TEMPLATE_SCAFFOLDING.md) — which starter files to adapt or keep.

## Architecture and data model

- [Backend domain model and endpoint boundaries](./architecture/domain-boundaries.md)
- [Prisma data model reference](./architecture/data-model.md)
- [Creator data model reference](./architecture/creator-data-model.md)
- [Ownership read model](./architecture/ownership-read-model.md)
- [Route error mapping](./architecture/route-error-mapping.md)
- [Adding a new creator route](./architecture/adding-new-creator-route.md)

## API reference

- [API endpoint reference](./api-endpoints.md) — detailed endpoint behavior.
- [API route inventory](./api-inventory.md) — current list of HTTP routes.
- [API and schema versioning](./api-versioning.md) — version response headers.
- [API timeout configuration](./api-timeouts.md)
- [Health and readiness endpoints](./health-endpoints.md)
- [API error response format](./error-response.md)
- [Error code registry](./ERROR_CODE_REGISTRY.md)
- [Contract error catalog](./api/error-catalog.md)
- [Trade webhooks](./webhooks.md)
- [Support tickets](./api/support-tickets.md)
- [Scheduled transfers](./api/scheduled-transfers.md)
- [Protocol-owned liquidity](./api/protocol-owned-liquidity.md)
- [Proposal snapshot votes](./api/proposal-snapshot-votes.md)
- [Merkle airdrops](./api/merkle-airdrops.md)
- [Marketplace concentration](./api/marketplace-concentration.md)
- [Key LP rewards](./api/key-lp-rewards.md)
- [Governance voting weight and tip leaderboard](./api/governance-voting-weight-and-tip-leaderboard.md)
- [Creator verification](./api/creator-verification.md)
- [Creator query normalization](./api/creator-query-normalization.md)
- [Creator list query precedence](./api/creator-list-query-precedence.md)
- [Account data export and deletion](./api/account-data-export-and-deletion.md)

## Feature guides

- [Admin DLQ and impersonation](./admin-dlq-and-impersonation.md)
- [Badge minting](./badge-minting.md)
- [Boolean query parser](./boolean-query-parser.md)
- [Request body size limits](./body-size-limits.md)
- [Contract event fixtures](./contract-event-fixtures.md)
- [Creator feed empty filters test](./creator-feed-empty-filters-test.md)
- [Creator list projection constants](./creator-list-projection-constants.md)
- [Creator request lifecycle](./creator-request-lifecycle.md)
- [Invoice protocol](./invoice-protocol.md)
- [List response helper](./list-response-helper.md)
- [Logging and PII scrubbing](./logging-pii-scrubbing.md)
- [Pagination and query limits](./pagination-and-query-limits.md)
- [Partitioning: trades and ingested_events](./partitioning.md)
- [Query normalization debug helper](./query-normalization-debug.md)
- [Rate limiting configuration](./rate-limiting.md)
- [Read-model rebuild](./read-model-rebuild.md)
- [Referral API additions](./referrals-api.md)
- [Referral earnings](./referral-earnings.md)
- [Referral tiers](./referral-tiers.md)
- [Sitemap and robots.txt](./sitemap.md)
- [Social metadata sync](./social-metadata-sync.md)
- [Soroban contract interaction service](./soroban-contract-service.md)
- [Stellar wallet signature format](./stellar-signature-format.md)
- [Unused exports report](./unused-exports-report.md)
- [Vesting](./vesting.md)

## Indexer

- [Indexer architecture](./indexer/ARCHITECTURE.md)
- [Pipeline reference](./indexer/PIPELINE_REFERENCE.md)
- [Chain event processing](./indexer/EVENT_PROCESSING.md)
- [Adding a handler](./indexer/ADDING_A_HANDLER.md)
- [Backfill runbook](./indexer/BACKFILL.md)
- [Dead-letter queue workflow](./indexer/DLQ_WORKFLOW.md)
- [Feature flags](./indexer/FEATURE_FLAGS.md)
- [Retry policy and backoff](./indexer/RETRY_BACKOFF.md)
- [Outage and gap recovery](./indexer/RECOVERY.md)
- [Price alert threshold check workflow](./indexer/PRICE_ALERTS.md)
- [Contributor expectations](./indexer/CONTRIBUTOR_EXPECTATIONS.md)
- [Ownership snapshot cleanup scaffold](./indexer/ownership-snapshot-cleanup.md)

## Operations, release, and security

- [Database migrations](./migrations.md) — naming, zero-downtime rules, rollback, irreversible changes.
- [Release checklist](./release-checklist.md)
- [Versioning and releases](./versioning-and-releases.md)
- [Server alert runbooks index](./runbooks/README.md)
- [API error runbook](./runbooks/api-errors.md)
- [API latency runbook](./runbooks/api-latency.md)
- [Indexer lag runbook](./runbooks/indexer-lag.md)
- [Queue backlog runbook](./runbooks/queue-backlog.md)
- [RPC pool runbook](./runbooks/rpc-pool.md)
- [Worker failures runbook](./runbooks/worker-failures.md)
- [Supply chain security](./security/supply-chain.md)
- [Open-source issue backlog](./open-source/issue-backlog.md)

## Contributing

- [CONTRIBUTING.md](../CONTRIBUTING.md) — workflow, source layout, tests, and CI checks.
- [README.md](../README.md) — project overview.
