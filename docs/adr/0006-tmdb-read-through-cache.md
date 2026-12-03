# ADR-0006 — TMDB is the catalogue; Postgres caches what has been looked at

**Status:** Accepted · 2026-12-03

## Context
Titles need names, posters, seasons and episode counts. TMDB covers films and
television worldwide — including Korean, Chinese and Japanese dramas and most
anime — through one free API. AniList and Open Library were considered for anime,
manga and books, and deferred: each is another ID scheme and another upstream to
keep working, for media the owner has not yet asked to track.

Library entries and reviews must reference something durable and must keep working
when TMDB is slow or down. Mirroring TMDB is far more data than 1,000 users will ever
touch.

## Decision
- **Search goes to TMDB live**, proxied by the server so the read token never reaches
  the browser.
- **Opening, adding or reviewing a title upserts it into `titles`** (and its
  `seasons`), keyed by `(source = 'tmdb', kind = 'movie' | 'tv', external_id)`.
  Library entries and reviews reference our row, not TMDB's id.
- **Stale rows refresh on read.** A title last fetched more than 7 days ago (1 day if
  the show is still airing) is served from the cache and refreshed in the background
  of that request. A failed refresh keeps the old row.
- **Images are not stored.** Rows keep TMDB's image paths; the browser loads them from
  `image.tmdb.org` at a size chosen per use.
- Attribution to TMDB appears in the footer and the README, as its terms require.

## Consequences
- **One upstream is load-bearing for discovery of new titles.** When TMDB is down,
  search fails with a message; everything already in someone's library still renders.
- **`TMDB_READ_TOKEN` is a required secret from step 5.** It has to be requested on a
  TMDB account; it was not verified from this machine at the time of writing, so the
  real response shapes are checked when step 5 begins.
- TMDB's per-IP rate limit (roughly 50 requests per second) is shared by every user
  behind one egress IP. At 1,000 users searching occasionally this is far away; a
  search debounce in the UI keeps it there.
- **Kind is film or TV, not "drama" or "anime".** Those are derived from genre and
  origin country for filtering, which is imperfect — a Japanese live-action drama and
  an anime are both Japanese TV.
- Adding AniList later means a second `source` and a choice about titles that exist
  in both. The schema allows it; the product question is unanswered.
- Posters depend on TMDB's CDN and on the CSP allowing it.
