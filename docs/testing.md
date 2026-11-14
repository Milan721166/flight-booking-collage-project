# Stage 1 validation and deployment

This is the historical Stage 1 report. The current frontend/API increment, 19 integration checks and two browser tests are described in [frontend.md](frontend.md).

## Verified result

Verified on November 11, 2026 with Node 22.17.0 and MySQL Community Server 8.0.45, on a dedicated loopback instance at port 3307. No existing database was modified. The two databases created for this project are `aerocore` and `aerocore_test`.

| Check | Result |
|---|---|
| Prisma schema validation | Passed, 56 models |
| Prisma client generation | Passed |
| Initial SQL migration on both empty databases | Passed |
| Repeat seed on development and test databases | Passed, no duplicate demo rows |
| TypeScript strict check, including seed and test runner | Passed |
| Vitest / MySQL integration suite | 7 tests passed |
| Dependency installation audit | 0 known vulnerabilities after patched tooling installation |

The tests exercise failed-transaction rollback, airport-code uniqueness, orphan foreign-key rejection, exactly-one resource target, positive reservation intervals, reservation ownership, seat uniqueness, restrictive parent deletion, seed row counts, and bcrypt password storage. They run against MySQL, not a mocked repository. They do not verify future authentication, scheduling conflict detection, concurrent interval reservation, or passenger workflows. Those require the later application services listed in the roadmap.

The initial migration was corrected during fresh-database testing: MySQL CHECK constraints on foreign-key columns require restrictive updates, so UUID references now use `ON UPDATE RESTRICT` and `ON DELETE RESTRICT`. The committed migration contains the corrected version. Custom CHECK constraints are maintained in SQL; Prisma schema generation alone will not recreate them. Review every future migration for preservation of these constraints.

## Running tests

1. Create a dedicated empty test database and grant its migration user access.
2. Set `DATABASE_URL`, `TEST_DATABASE_URL` and `DEMO_PASSWORD` in `backend/.env`. The two database names must differ. Supply a password at least 12 characters long.
3. Run `npm.cmd ci`, `npm.cmd run db:generate`, then `npm.cmd test` from the root.

The test runner refuses missing or shared database configuration. It deploys migrations and seeds the test database twice before running assertions. It never resets or drops a database. Constraint tests roll back or fail without persisting their test writes. Seed-count assertions assume a dedicated demo-only test database. Integration checks need access to local MySQL and permissions to launch Node worker processes; restricted execution environments may need an approved local execution context.

`.npmrc` uses `legacy-peer-deps=true` to work around npm 10.9.2 crashing while resolving optional Vitest browser/devtools peers. No browser packages are needed by Stage 1. Dependency versions are locked. The root overrides pin patched compatible ranges of Prisma tooling dependencies `deepmerge-ts` and `effect`; Prisma validation, generation, migration and seeding were verified with these overrides. Prisma 6 emits a package-level seed configuration deprecation notice; that warning does not prevent these commands from running.

## Database deployment

For local Docker development, set both Compose password variables, run `docker compose -f compose.mysql.yaml up -d --wait`, configure the matching database URL, then generate the client, deploy migrations and seed. For an existing MySQL 8 installation, create the database and dedicated user first. The migration account needs DDL privileges; a future runtime account should have only necessary DML privileges. Use MySQL 8.0.16 or later so CHECK constraints are enforced. Never run the fictional seed against a production database. Keep the database port private and use verified TLS for remote deployments.

There is no application production deployment in Stage 1. Future stages add the Express server, React build, health probes, worker lifecycle and complete deployment scripts. Before production use, define retention, encryption keys, backups, restore testing, migration rollback strategy and monitoring. AEROCORE remains an academic simulation.

## Stage 1 created-file inventory

| Area | Files |
|---|---|
| Root setup | `package.json`, `package-lock.json`, `.npmrc`, `.gitignore`, `compose.mysql.yaml`, `docker-compose.yml`, `README.md` |
| Backend setup | `backend/package.json`, `backend/tsconfig.json`, `backend/.env.example` |
| Database | `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, `backend/prisma/migrations/migration_lock.toml`, `backend/prisma/migrations/202611110001_initial/migration.sql` |
| Authoring | `scripts/build-schema.mjs` |
| Verification | `backend/scripts/test-database.ts`, `backend/tests/database.test.ts` |
| Documentation | `docs/architecture.md`, `docs/er-diagram.mmd`, `docs/roadmap.md`, `docs/testing.md` |

Ignored local artifacts: `backend/.env`, `.local-mysql/`, and `node_modules/`. These contain local secrets, database files and generated dependencies and must not be committed. The supplied demo password can be found locally in `backend/.env`; it is deliberately not printed in reports or chat.

Stage 1 is functional and verified. Stage 2 begins authentication, scoped authorization and audit services. No later stage has been started.
