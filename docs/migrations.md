# Database Migrations

This guide covers how to create, name, apply, and roll back Prisma migrations, and the zero-downtime rules that CI enforces for every new migration. Use it for both local development and production releases.

## 1. Migration naming and layout

All database migrations are managed with [Prisma Migrate](https://www.prisma.io/docs/orm/prisma-migrate) and live under `prisma/schema/migrations/`.

### File name format

```
<timestamp>_<description>
```

| Component     | Format                                               | Example                    |
| :------------ | :--------------------------------------------------- | :------------------------- |
| `timestamp`   | UTC timestamp in `YYYYMMDDHHMMSS`                    | `20260624120000`           |
| `separator`   | Underscore (`_`)                                     | `_`                        |
| `description` | Lowercase, underscore-delimited words for the change | `add_creator_wallet_index` |

Full example: `20260624120000_add_creator_wallet_index`.

This produces:

```
prisma/schema/migrations/
├── migration_lock.toml
└── 20260624120000_add_creator_wallet_index/
    └── migration.sql
```

`migration_lock.toml` is a single file at the root of the migrations folder. Do not copy or edit it.

### Naming rules

1. **Timestamps must be strictly increasing.** Never create a migration with a timestamp older than the latest existing migration.
2. **Descriptions use snake_case** (underscore-delimited) to keep paths readable.
3. **Descriptions should be brief but descriptive**, for example `add_creator_wallet_index` or `remove_deprecated_balance_column`.
4. **Do not rename migration directories after creation.** Prisma tracks applied migrations in `_prisma_migrations` by directory name; renaming breaks the link.
5. **Never edit an applied migration.** Prisma stores a SHA-256 checksum and refuses to run when an applied file changes.

### Creating a migration

```bash
# 1. Edit the Prisma schema files in prisma/schema/
# 2. Generate the migration (dev database must be running)
pnpm exec prisma migrate dev --name add_creator_wallet_index
# 3. Review the generated SQL in prisma/schema/migrations/<timestamp>_<name>/migration.sql
# 4. Run the checks
pnpm test
pnpm exec ts-node --transpile-only scripts/check-migrations.ts --base origin/main
```

`pnpm migrate` is a shortcut for `pnpm exec prisma migrate dev` (with no `--name`), which applies existing migrations and prompts when a new one is needed. On a fresh local database, `pnpm migrate` applies every committed migration.

### Checking migration status

```bash
pnpm exec prisma migrate status
```

This shows which migrations are applied, which are pending, and whether the database schema matches the Prisma schema files.

## 2. Zero-downtime rules enforced by CI

Schema changes must not break the app version that is still serving traffic during a rollout. A rolling deploy runs old and new instances against the same database for a period of time, so every migration has to work with both.

The `migration-safety` job in `.github/workflows/ci.yml` runs `scripts/check-migrations.ts` against every `prisma/schema/migrations/*/migration.sql` file that a pull request adds or changes. Historical migrations are not re-checked.

| Rule                        | Fails when a new migration contains                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `drop-column`               | `DROP COLUMN`                                                                                                   |
| `drop-table`                | `DROP TABLE`                                                                                                    |
| `alter-type`                | `ALTER TYPE`, `SET DATA TYPE`, or `ALTER COLUMN ... TYPE`                                                       |
| `rename`                    | `RENAME COLUMN` or `RENAME TO`                                                                                  |
| `index-not-concurrent`      | `CREATE INDEX` or `DROP INDEX` without `CONCURRENTLY` on a table that existed before the migration              |
| `concurrent-index-mixed`    | a `CONCURRENTLY` index statement in a file with any other statement (see [Creating indexes](#creating-indexes)) |
| `missing-lock-timeout`      | no `SET lock_timeout` statement (not required for a lone `CONCURRENTLY` index file)                             |
| `missing-statement-timeout` | no `SET statement_timeout` statement (same exemption)                                                           |
| `invalid-escape-hatch`      | a `-- migration-safe:` comment with a reason shorter than 10 characters                                         |

Two exemptions apply automatically:

- A plain `CREATE INDEX` is allowed on a table that the same migration creates, because nothing is reading or writing that table yet.
- Comments and string literals are ignored, so text such as `-- DROP COLUMN is discussed here` does not trigger a rule.

Run the check locally before you push:

```bash
pnpm exec ts-node --transpile-only scripts/check-migrations.ts --base origin/main
```

The rules are implemented in `scripts/check-migrations.ts` and `src/utils/migration-safety.utils.ts`.

### Starting every migration

Put these two lines at the top of each new `migration.sql`, except a file that holds only a `CONCURRENTLY` index (see [Creating indexes](#creating-indexes)). They make a migration give up instead of queueing behind a lock or running for minutes while the app waits:

```sql
SET lock_timeout = '5s';
SET statement_timeout = '30s';
```

`lock_timeout` aborts the statement if it cannot get its lock within five seconds, which is the usual cause of an outage during a migration. `statement_timeout` caps total runtime. If a migration hits either limit, Prisma marks it failed and nothing is half-applied, so retry it once the cause (usually a long transaction) is cleared.

### Expand, migrate, contract

Any change that removes or renames something has to happen in three releases, not one. Each release must be safe to run alongside the previous one.

#### 1. Expand

Add the new shape without removing the old one. Everything here is safe while old instances are running:

- add a nullable column, or a column with a default;
- create a new table, and indexes on that table;
- create an index on an existing table with `CREATE INDEX CONCURRENTLY`, in its own migration file (see [Creating indexes](#creating-indexes)).

Adding an enum value (`ALTER TYPE ... ADD VALUE`) is flagged by the checker. Use a text column with an application-side allow-list instead, or add the value with an escape hatch and a reason.

The application writes to both the old and the new shape. Reads still use the old shape.

#### 2. Migrate

Backfill existing rows into the new shape in batches. Use a script or a background worker, not a single `UPDATE` over the whole table. Verify the counts match before you move on.

Once every instance writes to the new shape and reads from it, the old shape is no longer used. Confirm this with a release, not an assumption.

#### 3. Contract

Remove the old shape in a later release: `DROP COLUMN`, `DROP TABLE`, or the old index. By this point no running instance depends on it. Because this is the only destructive step, it is the one that can be flagged for code-owner review.

#### Example: renaming a column

| Release | Migration                                      | App change                                  |
| ------- | ---------------------------------------------- | ------------------------------------------- |
| 1       | Add `display_name`, nullable                   | Write both `name` and `display_name`        |
| 2       | Backfill `display_name` from `name` in batches | Read `display_name` and fall back to `name` |
| 3       | Drop `name`                                    | Only `display_name` remains                 |

Each release is safe to roll back to the one before it.

### The escape hatch

Some statements are safe even though they look risky. Examples include a column that has been unused for a full release cycle, or a table that holds only a few rows and is locked for milliseconds. For those, add a comment that gives the reason:

```sql
-- migration-safe: legacy_score column unused since release 2026.10; verified no reads in prod logs
SET lock_timeout = '5s';
SET statement_timeout = '30s';
ALTER TABLE "Creator" DROP COLUMN "legacy_score";
```

Rules:

- The reason must be at least 10 characters and must say why the statement is safe.
- The escape hatch waives only the statement rules (`drop-column`, `drop-table`, `alter-type`, `rename`, and `index-not-concurrent`) for the whole file. It never waives the timeout rules.
- Every use is reported as a notice on the pull request. A code owner must approve the change. The repository's `CODEOWNERS` review rule is the enforcement point, so the migration file must be in a code-owned path.

### Creating indexes

Indexes on existing tables must use `CONCURRENTLY`:

```sql
CREATE INDEX CONCURRENTLY "Key_price_idx" ON "Key"("price");
```

`CONCURRENTLY` cannot run inside a transaction block, and Prisma can send a multi-statement file as one. So a file that contains a concurrent index must hold only that statement. The checker enforces this with `concurrent-index-mixed`, and it does not require the timeout `SET` lines for that file. The trade-off is that `lock_timeout` does not apply to that one statement. Keep concurrent index migrations small and run them off-peak.

### Money columns

Reward and fee amounts are stored in integer stroops (`BigInt` columns) and calculated with basis points; no floating-point arithmetic is used. Division rounds **down** to the nearest stroop, so the sum of rewards never exceeds the fee share. Legacy `Decimal` XLM columns are retained until the contract migration removes them, following the expand/contract process above.

## 3. Rollbacks

### Development

> [!IMPORTANT]
> Never run `prisma migrate reset` or `prisma migrate dev` against a production database. These commands are designed for local development only.

#### Option A: Full reset (fast, destructive)

This drops all data and re-applies all migrations from scratch. Use it when schema drift is severe or when you do not need to preserve development data.

```bash
pnpm exec prisma migrate reset --force
```

- Drops the database and recreates it.
- Re-applies all migrations.
- **All data in the development database is lost.** Re-run the seed afterwards:

```bash
pnpm exec ts-node prisma/seed.ts
```

#### Option B: Interactive rollback (preserves data)

To roll back the most recent migration while keeping data:

1. Identify the migration to roll back:

   ```bash
   pnpm exec prisma migrate status
   ```

2. Write a **down migration** SQL script that reverses the SQL (see [Irreversible migrations](#4-irreversible-migrations) for guidance).

3. Apply the rollback manually via `psql`:

   ```bash
   psql "$DATABASE_URL" < path/to/down-migration.sql
   ```

4. Remove the migration record from `_prisma_migrations` so Prisma knows it is no longer applied:

   ```sql
   DELETE FROM _prisma_migrations WHERE migration_name = '20260624120000_add_creator_wallet_index';
   ```

5. Delete the migration directory:

   ```bash
   rm -rf prisma/schema/migrations/20260624120000_add_creator_wallet_index
   ```

6. Verify the state:

   ```bash
   pnpm exec prisma migrate status
   # Should show no pending migrations and the rolled-back schema as current.
   ```

### Production

Rolling back a migration in production carries inherent risk. Follow the **forward-only** principle: prefer deploying a new migration that undoes the change rather than reverting an already-applied migration.

#### Safe rollback (recommended)

1. **Create a new migration** on a branch that reverses the schema change:

   ```sql
   -- Example: undo "DROP COLUMN IF EXISTS balance"
   ALTER TABLE creator ADD COLUMN IF NOT EXISTS balance DECIMAL(20, 7) NOT NULL DEFAULT 0;
   ```

2. Generate the migration locally:

   ```bash
   pnpm exec prisma migrate dev --name revert_add_creator_wallet_index
   ```

3. **Deploy the rollback migration** as part of a standard release with `pnpm exec prisma migrate deploy`.

4. **Verify** the schema is restored:

   ```bash
   pnpm exec prisma migrate status
   ```

#### Emergency rollback (deploy previous app version)

If you need to roll back the application code immediately and the migration cannot be reversed with a follow-up migration (for example, a forward-only migration has already run):

1. **Redeploy the previous app version** from the last green release tag.
2. **Disable the affected code path** with a feature flag if the new schema cannot be read by the old code.
3. **Do not revert migrations against production data** unless you have verified that no writes have occurred against the new columns or tables.
4. Open a hotfix issue to adapt the code to the current schema.

## 4. Irreversible migrations

Some schema changes cannot be cleanly reversed without data loss. These are called **forward-only** or **irreversible** migrations.

### Examples of irreversible operations

| Operation                           | Why it is irreversible                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `DROP COLUMN`                       | The column and its data are permanently removed (unless backed up beforehand).         |
| `DROP TABLE`                        | The entire table and all its data are removed.                                         |
| `ALTER COLUMN ... TYPE` (narrowing) | Changing `TEXT` to `VARCHAR(100)` truncates data; the original longer values are lost. |
| `ALTER COLUMN ... SET NOT NULL`     | If rows with NULL exist and are deleted during migration, that data is unrecoverable.  |
| `RENAME COLUMN` / `RENAME TABLE`    | Old references in code or other migrations may break silently.                         |
| Adding a `UNIQUE` constraint        | If duplicate values exist, the migration fails. Rolling back does not restore them.    |

### How to handle irreversible migrations

1. **Write a backup script first:**

   ```bash
   pg_dump "$DATABASE_URL" \
     -t target_table \
     --column-inserts \
     --data-only \
     > backup_target_table_$(date +%Y%m%d).sql
   ```

2. **Make the migration reversible in phases where possible:** use the [expand, migrate, contract](#expand-migrate-contract) pattern. Add the new column or table as nullable first, deploy and let the application write to both old and new locations, then drop the old structure in a later release after confirming nothing reads it.

3. **Document the irreversible migration in the migration SQL file as a SQL comment:**

   ```sql
   -- IRREVERSIBLE: Drops the legacy `balance` column.
   -- Data in this column will be permanently lost.
   -- Backup: see the release notes for the backup location.
   ALTER TABLE creator DROP COLUMN IF EXISTS balance;
   ```

4. **Flag it in the release notes** so operators are aware before deploying.

### Checklist before any irreversible migration

- [ ] Production data backed up (table-level dump).
- [ ] Irreversible operation documented in the migration SQL file.
- [ ] Release notes call out the irreversible change.
- [ ] Rollback plan documented in the release PR.
- [ ] Feature flag exists to disable the code path depending on the new schema (if applicable).

## 5. Compatibility check

Before merging a schema change, confirm the previous app version still works against the migrated database:

1. Deploy the migration to a staging database with sample data, while the previous release is still serving traffic.
2. Run the smoke suite against the previous release.
3. Only then roll out the new release.

The automated CI check covers the static rules above. The live compatibility run in step 2 is a manual release step for now.

## 6. Related

- [Release checklist](./release-checklist.md)
- [Versioning and releases](./versioning-and-releases.md)
- [Read-model rebuild](./read-model-rebuild.md)
- `scripts/check-migrations.ts` and `src/utils/migration-safety.utils.ts`, which implement the rules above
