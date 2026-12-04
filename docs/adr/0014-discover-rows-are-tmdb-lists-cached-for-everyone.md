# ADR-0014 — Discover rows are TMDB lists, cached once for everyone

**Status:** Accepted · 2026-12-05

## Context
Discovery's first part is rows of what is airing and trending (step 10). TMDB
has the lists — `discover`, `trending`, `now_playing` — but they are the same for
every viewer, and 1,000 people opening Discover would be 1,000 identical calls
against a rate limit keyed to the cluster's one address (ADR-0006). Personal
recommendations were considered and left out by the owner.

## Decision
- **Six rows**, each a TMDB list defined in `src/discover/rows.ts`: K-dramas,
  anime and C-dramas airing this week; trending shows and films; in theatres in
  Canada. Home shows the first two under "Continue watching".
- **The "airing" rows** keep shows with an episode in the next seven days that
  first aired within five years and are not in TMDB's Kids genre. Measured first:
  without the last two rules the anime row was Doraemon, Chibi Maruko-chan and
  Detective Conan.
- **Cached in Postgres** (`discover_rows`) for six hours, shared by everyone and
  every replica. A stale row is served at once and refreshed behind the response,
  once per process. Rows that depend on the date are cached per day.
- **A row TMDB cannot give is left out**, not the page.
- Region is Canada where TMDB asks for one (now playing); trending is worldwide.

- **Browsing** (step 11) asks TMDB live, one page at a time: eight kinds (each
  the reverse of how `labelFor` names a title), genres, years, still airing,
  a TMDB rating floor and an order, all in the address. Not cached: the
  combinations are endless and each is asked for rarely. It needs at least 10
  votes (20–100 when sorting by rating), because unrated variety shows otherwise
  lead the K-drama lists and five-vote 9.8s lead "best rated" (measured).
  "Still airing" is an episode within two weeks either side of today, because
  TMDB's "Returning Series" status is set for too few Korean shows.

## Consequences
- **A new season of an old show drops out of the airing rows** (Signal, first
  aired 2016, airing again in 2026). The five-year rule trades that for keeping
  decades-long series out.
- **"Airing" is TMDB's episode dates**, which are sometimes late or missing for
  Chinese and Korean shows; a row can be thin on a quiet week.
- **Rows are up to six hours behind TMDB.** Trending changes slowly; nobody will
  notice.
- **The cache only grows by a few rows a day** and deletes anything older than two
  days whenever it writes.
- **TMDB has no Romance genre for series**, the genre K-drama viewers want most;
  the browse page says so rather than offering a filter that cannot work.
- **Genres are cached per process for a day**, the one cache not in Postgres: a
  copy each replica rebuilds with one call costs nothing to lose (ADR-0004).
- **Browsing stops at page 500**, TMDB's own limit, whatever total it reports.
- Tests share the developer's database: they clear `discover_rows` before and after
  so a local server never serves their made-up rows.
