# ADR-0004 — Stateless pods; Postgres is the only state

**Status:** Accepted · 2026-12-03 · amended by ADR-0010 (images live on a volume)

## Context
Every sibling app is single-user and keeps something on the pod: an in-memory login
throttle, signed cookies whose only revocation is rotating a secret, photos on a PVC.
That is fine for one person and wrong for this one, which is meant for ~1,000 users
and to move to a cloud provider without redesign.

Moving well means: run two replicas without behaviour changing, point at a managed
database, and put files in object storage — all by configuration.

A Redis was considered for sessions and rate limits. At this scale it would be a
second stateful service to run, back up and secure, carrying data Postgres holds
comfortably.

## Decision
- **The application pod holds no state.** Read-only root filesystem, an `emptyDir`
  for `/tmp`, no PVC. Anything a second replica must see — sessions, rate-limit
  counters, catalogue cache — is in Postgres.
- **Configuration is twelve-factor.** Every setting is an environment variable;
  nothing reads a config file or derives a URL from request headers. `PUBLIC_ORIGIN`
  is the one source of absolute URLs.
- **Postgres is reached only through `DATABASE_URL`.** On the homelab it is a
  StatefulSet in the chart; in the cloud it is a managed instance and the StatefulSet
  is turned off by a value.
- ~~Files go to S3-compatible object storage when they first appear.~~ Superseded by
  ADR-0010: images live on a node-pinned volume, as in the sibling apps.
- **No Redis**, no queue, no second service until a measured need exists.

## Consequences
- **Every request that touches a session hits Postgres.** At this scale that is a
  primary-key lookup on a small table; it is the price of revocable sessions.
- **Rate limiting through Postgres is slower and coarser** than an in-memory bucket. It
  is applied only where it matters (sign-in callback, writes) rather than to every
  request.
- **The chart grows a switch** between in-cluster and external Postgres, and two code
  paths for nothing: the app does not know which it has.
- **Migrations must be safe under concurrency** from the start, since two pods can
  start together (ADR-0007).
- Background work — refreshing stale catalogue rows — has no worker to run on. It
  happens lazily on read until that is measurably too slow.
