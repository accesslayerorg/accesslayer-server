# Versioning and Releases

This document defines how `accesslayer-server` is versioned, released, verified at runtime, and rolled back (#1455).

## Versioning Policy

`accesslayer-server` follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) (`MAJOR.MINOR.PATCH`):

- **MAJOR** (`X.0.0`): Breaking changes to HTTP/GraphQL API contracts, removed endpoints/fields, or backwards-incompatible configuration/database requirements.
- **MINOR** (`0.X.0`): Backwards-compatible features (`feat:` commits), new endpoints, new optional env vars, or additive database migrations.
- **PATCH** (`0.0.X`): Backwards-compatible bug fixes (`fix:` commits), security patches (`security:`), or operational improvements that do not change public contracts.

Git tags use a leading `v` prefix matching `package.json` (for example, `v0.2.0` matches `"version": "0.2.0"`).

## Changelog Format

`CHANGELOG.md` follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).
Release notes are generated automatically from Conventional Commits with:

```bash
pnpm changelog:generate -- --from v0.1.0 --to HEAD --version 0.2.0
```

Each release section explicitly calls out:

1. **Changes** grouped by `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, and `Security`.
2. **Required Migrations**: Any `prisma/schema/migrations/**/migration.sql` files added or modified since the previous tag.
3. **New Environment Variables**: Any keys added to `.env.example` since the previous tag.
4. **Rollback**: The previous tag to redeploy and verification endpoints.

## Runtime Version and Commit Endpoint

The running server reports its build metadata on both `GET /status` and `GET /api/v1/status`:

```json
{
  "success": true,
  "status": "operational",
  "timestamp": "2026-12-24T12:00:00.000Z",
  "version": "0.1.0",
  "commit": "479b5c1abcdef",
  "services": [...]
}
```

Resolution order in `src/utils/version.utils.ts`:

- `version`: `APP_VERSION` env var -> `package.json#version` -> `"0.0.0"`.
- `commit`: `GIT_COMMIT_SHA` / `APP_COMMIT_SHA` / `GITHUB_SHA` / `VERCEL_GIT_COMMIT_SHA` (truncated to 12 chars) -> `git rev-parse --short=12 HEAD` -> `"unknown"`.

Values are resolved once and cached in memory (`O(1)` per request).

## Release Steps

1. Confirm `main` is green (`pnpm lint`, `pnpm build`, `pnpm check:dependencies`, `pnpm check:queries`, relevant Jest suites).
2. Complete the [Backend release checklist](./release-checklist.md).
3. Bump `package.json` version to the target SemVer version and promote the `[Unreleased]` section in `CHANGELOG.md` to `## [X.Y.Z] - YYYY-MM-DD`.
4. Generate/review release notes:
   ```bash
   node scripts/generate-changelog.mjs --version X.Y.Z
   ```
5. Merge the release PR to `main`.
6. Create and push the matching annotated tag (or dispatch the **Release** workflow manually):
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z"
   git push origin vX.Y.Z
   ```
7. `.github/workflows/release.yml` verifies that `package.json` matches the tag, generates `release-notes.md`, and publishes the GitHub Release.
8. Deploy the tagged build, passing `APP_VERSION` and `GIT_COMMIT_SHA` in the runtime environment if `.git` is excluded from the container image.
9. Verify post-deploy:
   - `GET /api/v1/status` returns the expected `version` and `commit`.
   - `GET /api/v1/health/ready` returns `200`.
   - `pnpm exec prisma migrate status` reports no pending migrations.

## Rollback Steps

1. Re-deploy the previous green release tag (e.g., `vX.Y.Z-1`).
2. Confirm `GET /api/v1/status` reports the previous `version` and `commit` and `GET /api/v1/health/ready` returns `200`.
3. **Database migrations**: Migrations follow expand/contract zero-downtime rules (`docs/migrations.md`).
   - Do **not** run destructive rollback SQL against production tables holding live writes.
   - Leave additive tables/columns in place while running the previous application version.
   - If a migration introduced a broken behavioral path, disable the feature flag (e.g., `EMAIL_QUEUE_ENABLED=false`) and ship a forward fix.
4. Record the incident and rollback reason on `POST /status/incidents` (admin wallet) and open a follow-up issue.
