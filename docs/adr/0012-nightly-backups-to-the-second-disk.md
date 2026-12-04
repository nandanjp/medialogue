# ADR-0012 — Nightly backups to the second disk, from a CronJob in the chart

**Status:** Accepted · 2026-12-04

## Context
Everything durable — Postgres on a `local-path` volume, pictures on
`/mnt/drive1/medialogue` (ADR-0010) — existed once, on one disk. Before anyone
other than the owner signs in, that had to change.

The owner offered to skip backups because the first users will be few. Kept,
because what is at risk is writing: TMDB's data can be fetched again, a review
cannot. The homelab has a second disk, `drive2`, so a copy there costs nothing
but space. Off-machine copies (a bucket) were weighed and deferred: they need a
credential and a provider, for a risk — losing the whole machine — that is
smaller than losing one disk.

## Decision
- A **CronJob in the chart**, nightly at 03:30 Toronto time, running
  `charts/medialogue/files/backup.sh` in the same Postgres image as the database.
- **The database** is dumped with `pg_dump --format=custom` to
  `/mnt/drive2/medialogue-backups/db/medialogue-<UTC time>.dump`, written under a
  temporary name and renamed, and dumps older than 14 days are deleted.
- **Pictures** are mirrored to `…/images/`, file by file, never deleting. A
  picture's file is named by its id and never changes, so copying what is new is
  a complete copy, and every dump still kept finds the pictures it names.
- It runs as the app's user (65532) with the app's `fsGroup`, so it reads the
  pictures without changing their ownership; the pictures are mounted read-only.
- The backup folder is a static `local` volume on `drive2`, pinned to the node,
  `Retain` and `Prune=false`, as the pictures' is on `drive1`.

## Consequences
- **Same machine.** This survives a disk, not the homelab. Copying `drive2` off the
  machine is the next step if that risk ever matters.
- **Up to a day of writing can be lost** — whatever changed since 03:30.
- **The picture mirror only grows.** Pictures swept from the app stay in the
  backup forever. Pruning it means comparing against every kept dump, which is not
  worth doing until the disk says so.
- **A dump and the mirror are not taken at the same instant.** A picture uploaded
  between the two is in the mirror but no dump; one deleted between them is in a
  dump and, being mirror-only, in the mirror too. Neither loses anything.
- **Measured, not assumed**: busybox's `cp -Rn` silently skips a directory that
  already exists in the copy, which would have stopped backing up new pictures
  after the first night. The script copies file by file instead. A dump restored
  into an empty database matched the source's row counts exactly.
- **Nobody is told when a backup fails.** A failed Job shows in `kubectl get jobs`
  and Argo CD, nowhere else. Alerting is outside this app.
- The dumps contain every user's email address and reviews; `drive2` is as
  sensitive as the database.
