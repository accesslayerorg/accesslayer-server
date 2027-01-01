# Contributing to Access Layer Server

Thanks for contributing to the backend for Access Layer, a Stellar-native creator keys marketplace.

## Before you start

- Read the [README](./README.md) for context.
- Review the [Backend Domain Model and Endpoint Boundaries](./docs/architecture/domain-boundaries.md).
- Review the [Creator Data Model Reference](./docs/architecture/creator-data-model.md) for field types and constraints.
- Review the scoped backlog in [docs/open-source/issue-backlog.md](./docs/open-source/issue-backlog.md).
- Keep pull requests limited to one backend issue or one documentation improvement.
- Open a discussion before changing core API shape or background processing architecture.

## Local setup

For the complete walkthrough — prerequisites, environment file gotchas, database, migrations, seeding, and verification — follow the [Local Development Setup Guide](./docs/local-development-setup.md). The short version:

1. Install the Node.js version in [`.nvmrc`](./.nvmrc) (`nvm use` / `fnm use`) and `pnpm`. Unsupported Node versions fail at `pnpm install`.
2. Copy `.env.example` to `.env`.
3. Install dependencies:

```bash
pnpm install
```

4. Generate Prisma client:

```bash
pnpm exec prisma generate
```

5. Start the dev server:

```bash
pnpm dev
```

6. (Optional) Seed deterministic local data — three users with wallets and
   creator profiles, sufficient to exercise list, read, and ownership-gated
   write flows:

```bash
pnpm exec ts-node prisma/seed.ts
```

See [docs/contributor-seed.md](./docs/contributor-seed.md) for the full
fixture catalogue, reset workflow, and example requests.

## Verification commands

```bash
pnpm lint
pnpm build
pnpm test
```

To reproduce the CI full Jest suite locally with PostgreSQL and Redis:

```bash
pnpm db:test:up
DATABASE_URL=postgresql://postgres:password@localhost:5432/accesslayer_test REDIS_URL=redis://localhost:6379 pnpm test
```

Run `pnpm exec prisma generate` again whenever Prisma schema changes.

## Writing Integration Tests

When adding new endpoints, you must include an integration test that exercises the full request lifecycle against a database.

### Folder Structure and Naming

Integration tests belong in the `src/__tests__/integration/` directory (for cross-module tests) or adjacent to the controller they test (e.g., `src/modules/creators/creators.integration.test.ts`). They must be suffixed with `.test.ts` or `.integration.test.ts`.

### Seeding the Database

Use Prisma to seed test fixtures in a `beforeAll` block, and ensure you clean them up in an `afterAll` block to maintain a pristine test environment. Do not rely on external seed scripts for unit or integration tests.

### Minimal Worked Example

```typescript
import supertest from 'supertest';
import app from '../../app';
import { prisma } from '../../utils/prisma.utils';

describe('GET /api/v1/example', () => {
   beforeAll(async () => {
      // 1. Seed database with test fixtures
      await prisma.user.create({
         data: {
            id: 'test-user',
            email: 'test@example.com',
            passwordHash: 'hash',
            firstName: 'Test',
            lastName: 'User',
         },
      });
   });

   afterAll(async () => {
      // 2. Clean up fixtures
      await prisma.user.delete({ where: { id: 'test-user' } });
      await prisma.$disconnect();
   });

   it('returns 200 and data for an existing record', async () => {
      // 3. Execute the request
      const res = await supertest(app).get('/api/v1/example/test-user');

      // 4. Assert response
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
   });
});
```

### Running Integration Tests Locally

To run only the integration tests, you can use jest with a path or name filter:

```bash
pnpm test -- src/__tests__/integration
# or run a specific file
pnpm test -- creator-holders-404.test.ts
```

## Backend contribution rules

- Do not commit secrets, service accounts, or live credentials.
- Use `.env.example` for safe placeholders only.
- Keep API contracts explicit and documented.
- Prefer clear domain names tied to Access Layer, not legacy template modules.
- Add validation and error-handling behavior when introducing new endpoints.

## Good first issue guidance

Good first issues in this repo should:

- avoid production credentials or third-party account dependencies
- have a narrow API or documentation scope
- include acceptance criteria and test instructions
- avoid broad data model refactors

## Questions

If repo boundaries are unclear, confirm whether the work belongs in the client, server, or contracts repository before starting implementation.

## Source layout

The server uses one folder layout:

```text
src/
├── app.ts                 # Express app assembly and global middleware
├── server.ts              # HTTP server bootstrap
├── middlewares/           # ALL Express middleware and guards
├── modules/               # Feature modules (the only place for routes)
│   ├── index.ts           # Router composition; mounts every feature router
│   └── <feature>/
│       ├── <feature>.routes.ts
│       ├── <feature>.controllers.ts
│       ├── <feature>.service.ts
│       └── <feature>.schemas.ts
├── jobs/                  # ALL background tasks: scheduled jobs, workers, the worker registry
├── services/              # Cross-module domain services
├── utils/                 # Shared helpers (response, cursor, JWT, logging, …)
├── constants/             # Shared constants
├── types/                 # Shared TypeScript types
├── clients/               # External clients (Horizon, Soroban RPC, …)
├── docs/                  # OpenAPI generation and docs routes
└── graphql/               # GraphQL endpoint
```

Rules:

- Middleware and guards go in `src/middlewares/` (including feature-adjacent
  helpers such as `src/middlewares/reputation/`). The old `src/middleware/`
  directory is retired and ESLint blocks imports from it.
- HTTP routes live inside their feature module under `src/modules/<feature>/`.
  The old top-level `src/routes/` directory is retired and ESLint blocks
  imports from it.
- Compose routers in `src/modules/index.ts` (or `src/app.ts` for a small
  number of top-level mounts) instead of importing routes across modules.
- New HTTP endpoints must be registered by adding a router to the feature
  module and mounting it in `src/modules/index.ts`.
- Each feature has exactly one module folder, named in the plural
  (`creators`, `wallets`, `webhooks`). The singular `creator`, `wallet` and
  `webhook` folders are retired: `creator` and `wallet` were merged into
  `creators` and `wallets`, and the unmounted `webhook` module (it called a
  `webhookSubscription` Prisma model that does not exist) was removed. The
  live webhook code is `src/modules/webhooks/`. A feature may mount several
  routers from its folder (for example `creators` has `creator.routes.ts`,
  `creators.routes.ts` and `creator-reputation.routes.ts`); that is one module,
  not a reason for a second folder.
- Background tasks live in `src/jobs/` only. Scheduled jobs, long-running
  workers and `workerRegistry.ts` share that folder, with tests in
  `src/jobs/__tests__/`. The old `src/workers/` directory is retired.
- When you move or merge folders, rewrite imports and `jest.mock` paths with
  the move (not by hand-editing paths later), and update any path in
  `eslint.config.js`, `scripts/*-baseline.json` and the docs. Stale entries in
  `scripts/dependency-baseline.json` fail `pnpm check:dependencies`.

## Import cycles and module boundaries

Run `pnpm check:dependencies` locally. CI runs the same check.
The checker uses TypeScript's module resolution to inspect imports and
re-exports in production source files under `src`. Cross-module imports
of route and controller files are disallowed. Compose HTTP routes in
`src/modules/index.ts` or call the owning module's service API.

Run `pnpm check:dependencies --report` to inspect the current cyclic
edges and boundary violations. The tracked exceptions in
`scripts/dependency-baseline.json` identify the owning component and
the cleanup needed. Remove an exception when its edge is fixed.
