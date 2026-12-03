# ADR-0007 — Migrations run in an init container, under a Postgres advisory lock

**Status:** Accepted · 2026-12-03

## Context
`triptrack` (its ADR-0006) runs Drizzle migrations from an init container and notes
that this is safe only because it has one replica: two pods starting together would
migrate concurrently. This app is meant to run more than one replica (ADR-0004), and
a cloud deployment would start several at once.

## Decision
An init container runs `dist/migrate.js` with only `DATABASE_URL`, as in
`triptrack`, retrying its first connection with backoff. Before migrating it takes
`pg_advisory_lock` on a fixed key and holds it until done, so concurrent migrators
queue and the later ones find nothing to do.

## Consequences
- Safe at any replica count, at the cost of one extra statement. **Verified, not
  assumed:** three of Drizzle's migrators started together on an empty database
  without the lock left two failed (`duplicate key value violates unique constraint
  "pg_namespace_nspname_index"` — both raced to create the `drizzle` schema). With
  the lock all three succeed; `test/migrations.test.ts` keeps it that way.
- **Every migration must be backward compatible for the length of a rollout**: the old
  pod serves against the new schema while the new pod starts. Expand, deploy, then
  contract. This is the most likely way to cause an outage.
- A failed migration crash-loops the new pod rather than failing the sync up front;
  the old pod keeps serving.
- The image carries the `drizzle/` SQL alongside the bundles; `.dockerignore` must
  never exclude it.
- Managed Postgres behind a transaction-mode pooler (PgBouncer, some cloud proxies)
  does not hold session-level advisory locks. The migrator must use a direct
  connection there.
