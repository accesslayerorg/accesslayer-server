# Changelog

All notable changes to `accesslayer-server` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Persistent outgoing email queue (`email_messages`) with idempotency keys, exponential backoff retries, dead-letter visibility, admin replay, and retention cleanup (#1447).
- Version and commit metadata exposed on `GET /status` and `GET /api/v1/status`, automated changelog generation script (`scripts/generate-changelog.mjs`), and tag-driven GitHub Release workflow (#1455).
- Admin routers refactored into focused sub-routers with dedicated services, Zod input validation, and audit logging on every mutation (#1421).
- Shared pagination enforcement, bounded background job batching, and CI guard script (`scripts/check-unbounded-queries.mjs`) for unbounded `findMany` queries (#1423).

### Required Migrations

- `prisma/schema/migrations/20261224000000_add_email_queue/migration.sql` (additive: creates `EmailDeliveryStatus` enum, `email_messages` table, and indexes).

### New Environment Variables

- `EMAIL_QUEUE_ENABLED` (default: `true`)
- `EMAIL_QUEUE_POLL_INTERVAL_MS` (default: `5000`)
- `EMAIL_QUEUE_BATCH_SIZE` (default: `20`)
- `EMAIL_QUEUE_MAX_ATTEMPTS` (default: `5`)
- `EMAIL_QUEUE_RETRY_BASE_MS` (default: `5000`)
- `EMAIL_QUEUE_RETRY_MAX_MS` (default: `300000`)
- `APP_VERSION` (optional override for reported version)
- `GIT_COMMIT_SHA` (optional override for reported commit SHA)

### Rollback

- Redeploy the previous release image/tag and verify `GET /api/v1/health/ready` and `GET /api/v1/status`.
- Leave additive expand/contract migrations (`email_messages`) in place during app rollback.
- See [docs/versioning-and-releases.md](./docs/versioning-and-releases.md) for the full rollback procedure.

## [0.1.0] - 2026-12-24

Initial versioned baseline for `accesslayer-server`.

### Added

- Express 5 + TypeScript off-chain API server for Access Layer on Stellar/Soroban.
- Multi-file Prisma schema and migration suite for PostgreSQL.
- Modular domain routers mounted under `/v1` and `/api/v1`, plus read-only GraphQL endpoint at `/api/v1/graphql`.
- Staged Soroban contract event indexer pipeline (`fetch` -> `decode` -> `dispatch` -> `checkpoint`) with handler registry and backfill runner.
- Background workers and scheduled jobs for caching, TWAP, price movement detection, retention, partitions, order matching, and health probes.
- Platform health and status endpoints (`/api/v1/health`, `/status`, `/api/v1/status`).
- OpenAPI / Swagger UI documentation and generated TypeScript SDK (`packages/sdk`).

### Required Migrations

- All baseline migrations up to `20261221100100_add_balance_checkpoints_key_index/migration.sql`.

### New Environment Variables

- Baseline configuration defined in `.env.example` (validated at startup by `src/config.ts`).

### Rollback

- As the initial baseline tag, rollback requires restoring the previous deployment artifact or database snapshot if upgrading from an untagged commit.
- See [docs/versioning-and-releases.md](./docs/versioning-and-releases.md).
