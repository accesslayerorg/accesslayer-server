# Testing (Jest)

This project uses Jest with `ts-jest` (`tsconfig.jest.json`) and a single root `jest.config.js`.

## Projects

`jest.config.js` defines two auto-discovered projects so new tests are picked up without editing config:

- **`unit`** — matches `src/**/*.test.ts` and `loadtest/**/*.test.ts`, excluding `*.integration.test.ts` and `src/__tests__/integration/**`.
- **`integration`** — matches `src/**/*.integration.test.ts` and `src/__tests__/integration/**/*.test.ts`.

Both projects share the same base environment (`node`, roots `src`/`loadtest`, `jest.setup.ts`, `jest.integration.setup.ts`).

## Naming conventions

- Unit tests: `*.test.ts` (or under `__tests__`), not named `*.integration.test.ts`.
- Integration tests: `*.integration.test.ts` or placed under `src/__tests__/integration/`.
- `jest.integration.setup.ts` un-mocks `@prisma/client` and disconnects the real Prisma client after each integration test file. Unit tests keep the global Prisma mock from `jest.setup.ts`.

## Commands

```bash
# full suite (all unit + integration tests, auto-discovered)
pnpm test

# by project
pnpm test --selectProjects unit
pnpm test --selectProjects integration

# a specific file / pattern
pnpm test --runInBand --runTestsByPath src/path/to/file.test.ts
```

To reproduce the CI full Jest suite locally with PostgreSQL and Redis:

```bash
pnpm db:test:up
DATABASE_URL=postgresql://postgres:password@localhost:5432/accesslayer_test REDIS_URL=redis://localhost:6379 pnpm test
```

## Integration environment flags and services

Integration tests that need a real database are guarded by env flags and skip when the flag/service is not set. Workflows provide the services and flags:

- **Postgres** (required for DB/HTTP integration tests): start locally with `pnpm db:test:up` (or docker compose). Apply schema with `pnpm exec prisma db push --skip-generate` against the test `DATABASE_URL`.
- `RUN_SCHEDULED_TRANSFER_INTEGRATION=1`, `RUN_AIRDROP_INTEGRATION=1` — key-state DB integrations (used by `key-state-tests` workflow, Postgres service).
- `RUN_CAMPAIGN_INTEGRATION=1`, `RUN_GOVERNANCE_TIPS_INTEGRATION=1`, `RUN_POL_INTEGRATION=1` — community-state DB integrations (used by `community-state-tests` workflow, Postgres service).
- `RUN_INVOICE_PROTOCOL_INTEGRATION=1` — invoice protocol DB integration (CI job with Postgres).

`jest.integration.setup.ts` handles real Prisma client lifecycle for files detected as integration tests.

## Domain coverage-gated CI jobs

Two workflows enforce scoped coverage gates (thresholds and covered source files are defined in the workflow command, not as hand-listed test files):

- `.github/workflows/key-state-tests.yml` — runs unit+integration tests matching key-state domain patterns (airdrops/marketplaces/scheduled-transfers/concentration modules, and the airdrop/marketplace/scheduled-transfer indexer, key holder balance invalidation, sanctioned-address, order-keeper tests) with coverage over the key-state source scope.
- `.github/workflows/community-state-tests.yml` — runs unit+integration tests matching community-state domain patterns (`campaign-read.service` and `campaign.routes.integration` tests, pol/tips modules, governance voting-weight/tips tests, campaign-indexer/tip-anonymity indexer tests) with coverage over the community-state source scope.

Both keep `global` coverage thresholds at 80% lines / 80% statements for their scoped source lists and run with Postgres services + the env flags above. New tests matching these directory/filename patterns are picked up automatically.
