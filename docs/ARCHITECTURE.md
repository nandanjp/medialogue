# Architecture

The north star. What this is, what it is made of, and where the boundaries are.
Kept current — a stale architecture doc is worse than none.

## What it is

A personal catalogue of film and television — dramas, anime, series and films — that
many people keep side by side. Each user keeps a library of titles with a status
(plan to watch, watching, completed, on hold, dropped) and, for a show, how far
through it they are. They write reviews of a title or a season as documents, not
text boxes: headings, quotes, spoiler blocks, a rating and a one-line verdict.
Reviews are private unless their author makes them public; public reviews are what a
later discovery page is built from.

Consumed by people over the web, on a phone and a laptop. It completes what the
earlier `dramadive` and `mediadive` set out to do. There is no second system
consuming this and no public API.

The difference from its siblings (`triptrack`, `endgame`, `vault`) is scale and
tenancy: it is designed for on the order of **1,000 users** and must be movable to
a cloud provider without redesign (ADR-0004).

## Shape

One deployable. One image, one hostname. Apart from the image volume
(ADR-0010) the pod is stateless, so replicas on the node are a number, not a
redesign.

```
browser
  └── Traefik (Cloudflare Tunnel, medialogue.nandan-hl.dev)
        └── medialogue  ── Hono on Node 24, :8080
              ├── /api/auth/*      google start · google callback · me
              │                    sign out · sign out everywhere
              ├── /api/catalog/*   search · title · season      ── TMDB (read-through)
              ├── /api/discover    airing and trending rows     ── TMDB lists, cached 6 h
              │                    browse · genres               ── TMDB discover, live
              ├── /api/library/*   entries · status · progress · next episode
              ├── /api/reviews/*   title and season reviews · rating · verdict · body
              ├── /api/images/*    upload · serve (authorised per image)
              ├── /api/profile     handle · public name
              ├── /api/public/*    public reviews, profiles, the feed and a title's
              │                    reviews; no session needed
              ├── /@handle[/slug]  index.html with that page's link preview (ADR-0013)
              ├── /api/*           404 as JSON, never the SPA
              ├── /*               React SPA, served as static assets
              └── /health*         startup · readiness · liveness

  init container (same image, `dist/migrate.js`) applies Drizzle migrations under a
  Postgres advisory lock before the app container starts — ADR-0007
        └── Postgres (homelab: in-cluster StatefulSet; cloud: any managed Postgres)
  /data/images  ── static local PV at /mnt/drive1/medialogue, pinned to the node

  outbound: accounts.google.com / oauth2.googleapis.com (sign-in only)
            api.themoviedb.org (catalogue misses and refreshes)
  browser → image.tmdb.org for posters, directly; YouTube/Vimeo players and any
            https image host named in a review
```

The React bundle is built in CI and served by the same Hono process, so the SPA and
the API ship as one artifact and cannot version-skew. Both sides import the same
TypeScript types. The interface is the shared Notion kit copied in (ADR-0009).

## Boundaries

**Owns:** users and sessions, each user's library and progress, reviews and their
visibility, the resized images in reviews, and a cache of the TMDB metadata those
reference.

**Deliberately outside:**

- **Identity.** Google proves who someone is; there are no passwords, no email
  verification and no reset flow here (ADR-0005). The cost is that a user who loses
  their Google account loses access.
- **The catalogue of record.** TMDB is. The cache holds what has been looked at, not
  a mirror; there is no nightly crawl.
- **Image processing.** The browser resizes; the server stores bytes it never
  decodes (ADR-0010). Posters and backdrops stay on TMDB's CDN.
- **Fetching URLs.** Link cards show what the author typed; the server never fetches
  a user-supplied URL, so there is no path to reach the cluster's network from a
  review.
- **Social graph.** No follows, feeds or notifications. Public reviews are readable;
  nothing is pushed.
- **Books, manga and other non-TMDB media.** Out of scope until there is a reason; the
  catalogue table carries a `source` column so a second upstream is additive.

## Data

Durable state is Postgres plus the image volume. The rest of the pod is disposable;
`/tmp` is an `emptyDir` and the root filesystem is read-only.

- `users` — keyed by our own id; Google's `sub` is unique and is what identifies a
  returning user. Email and name are copies refreshed at each sign-in, not keys.
- `sessions` — the SHA-256 of a random 256-bit token, the user, created, last-seen
  and expiry. Deleting a row signs that browser out.
- `titles`, `seasons` — the TMDB cache, keyed by `(source, kind, external_id)`, with
  `fetched_at` driving refresh (ADR-0006).
- `discover_rows` — TMDB's lists for the Discover page, one row per list (per day
  for the ones that depend on the date), shared by everyone (ADR-0014).
- `library_entries` — one per user per title: status (watching, planned, completed,
  on hold, dropped) and progress as "watched up to (season, episode)", both enforced
  by check constraints. `started_at` and `finished_at` are instants, not dates, so
  they show in the reader's timezone; a finish day you pick is kept as noon UTC, so
  it stays that day when you travel. The rules — dates follow the status unless a finish is given, a rewatch
  starts over, a show completes itself on its last episode unless still airing —
  are `transition()` in `src/library/store.ts`. Episode counts come from the cached
  seasons, so a show that gains episodes shows them once its row refreshes.
- `reviews` — one per user per title, plus at most one per user per season
  (`UNIQUE NULLS NOT DISTINCT`, so the whole-title review is unique too): rating out
  of ten in halves, stored as 1–20 (ADR-0021), verdict, the body as `jsonb` blocks with a `revision`
  for conflict detection (ADR-0008), a cover (below), and `visibility` with
  `published_at` (ADR-0013).
- `users.handle` and `users.public_name` — the public side of an account; the
  Google name, picture and email are never shown publicly.
- `images` — owner, the review it belongs to (if any), shape, size and
  `unused_since`; the bytes are two files on the volume under the owner's
  directory, written and read only by `src/images/files.ts`. Unused for a day, they
  are swept on the owner's next upload; a 250 MiB quota per user (ADR-0010). A
  review's cover is an upload (`header_image_id`) or a TMDB still
  (`header_backdrop`), never both.

On the homelab Postgres sits on a `local-path` PVC and images on a static PV, both
node-local and unreplicated. A nightly CronJob dumps the database and mirrors the
pictures to the second disk (ADR-0012), keeping 14 days of dumps; restoring is in
`DEPLOY.md`. It survives a disk, not the machine.

## Contracts

- **Google OAuth.** The redirect URI `${PUBLIC_ORIGIN}/api/auth/google/callback` is
  registered in the Google Cloud console. Changing the hostname, or moving to the
  cloud, means adding the new URI there first.
- **TMDB.** API terms require attribution and forbid presenting the data as our own;
  the footer carries it. IDs are TMDB's and are stable.
- No other repo consumes this.

## Accepted risks

- **Single node, single Postgres, images on a node-pinned volume.** No fault
  tolerance until it moves. Moving means a change of `DATABASE_URL` and an object
  storage backend for the one images module, plus copying the files (ADR-0010).
- **TMDB is load-bearing for anything not yet cached.** When it is down, search and
  unseen titles fail with a clear message; libraries and reviews keep working from the
  cache.
- **Google is load-bearing for signing in.** When it is down, nobody new can sign in;
  existing sessions keep working.
- **Open sign-up on a homelab.** Anyone with a Google account can create a user, which
  costs a row each. Abuse would show up as rows, not load; a sign-up switch
  (`SIGNUPS_OPEN`) is cheap to add if it ever does.
- **Reviews can embed third-party content.** Videos and web pictures are loaded by
  readers' browsers from their hosts, which learn who read a public review.
- **Review documents are JSON we render.** The block schema is validated on write and
  rendered as React elements, never as HTML, so a hostile document cannot inject
  script. Any future HTML or link block must keep that true.

## Decisions

See `adr/`. Anything argued about goes there rather than being re-litigated here.
