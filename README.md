# medialogue

A catalogue of the shows and films you watch — a watchlist with progress, and rich
reviews written as documents. Multi-user, signed in with Google. Runs on a
single-node k3s homelab, delivered continuously by Argo CD.

## Roadmap

Built lean, one deployable step at a time. The delivery pipeline comes before the
features, so everything after step 2 lands through a mechanism already proven to
work.

- [x] **1 — Walking skeleton.** Hono on Node with `/health` and nothing else. Boots
      with no environment, no required configuration.
- [x] **2 — CI/CD and infra.** Helm chart, Argo CD Application, image build that
      pins its own tag. Adds probes, graceful shutdown and the rollout strategy.
      Proven by pushing a commit and reading the SHA back off `/health`.
- [x] **3 — Postgres and migrations.** In-cluster Postgres, Drizzle, the migration
      init container holding an advisory lock (ADR-0007), and database tests in CI.
      One table, `users`, to prove the path; the app itself connects from step 4.
- [x] **4 — Sign in with Google.** OIDC authorization-code flow with PKCE, `users`
      and `sessions` tables, sign-out, sign-out-everywhere, the auth middleware and
      the cross-user isolation test harness every later route uses (ADR-0005). The
      SPA arrives here with the kit (ADR-0009): a sign-in screen and an empty
      signed-in shell.
- [x] **5 — Catalogue.** TMDB search and a title page (overview, seasons, poster),
      read through a Postgres cache (ADR-0006). Attribution in the footer.
- [x] **6 — Library.** Add a title with a status — plan to watch, watching,
      completed, on hold, dropped — and episode progress for shows. The library
      page as a sortable table grouped by status and filtered by status chips, or as
      posters (ADR-0011), with start and finish dates kept automatically.
      "Continue watching" on the home page.
- [x] **7 — Reviews.** A review per title and optionally per season: rating,
      one-line verdict and a block-document body — text, headings, lists, to-dos,
      quotes, dividers, spoilers, video and link blocks, and image blocks that
      take a web link (ADR-0008). Private by default. The reviews page lists yours
      as a sortable table.
- [x] **8 — Uploaded images.** The image volume, browser-side resizing, upload and
      authorised serving, the per-user quota and the orphan sweep (ADR-0010).
      Image blocks take uploads; a review gains a header image, uploaded or one of
      the title's TMDB backdrops.
- [x] **9a — Backups and account deletion.** Nightly dumps of Postgres and a
      mirror of the pictures on the second disk (ADR-0012); deleting an account
      removes everything it made, files included.
- [x] **9b — Public reviews.** Handles and display names; make a review public; a
      public, signed-out page for it and a public profile listing a person's public
      reviews; link previews written by the server (ADR-0013).
- [x] **10 — Discover: airing and trending.** A Discover page of rows — K-dramas
      airing this week, anime this season, C-dramas, trending shows and films, in
      theatres — cached in Postgres for everyone, with two rows on Home and a quick
      add to your library (ADR-0014).
- [x] **11 — Browse with filters.** Pick a kind (K-drama, anime, film…), then genre,
      years, still airing, rating and order; a paged grid, every choice in the URL.
- [x] **12 — Reviews from other people.** Recent public reviews on Discover, and a
      title's public reviews on its page.
- [x] **13 — The kit as a package.** `@kujoforall/paper-ui` replaces the copied kit: its
      components, editor, helpers, stylesheet and theme (ADR-0016).
- [x] **14 — The kit's shell.** The sidebar app with the shows on the go, the header and
      breadcrumbs, ⌘K to jump to a page, a title or a review, and a sign-in beside a
      shelf of posters and a review.
- [x] **15 — The library and reviews as databases.** The kit's database: a table, a board
      by status and posters for the library; a table, covers and a list for reviews,
      edited in place (ADR-0017).
- [x] **16 — Title and review pages as documents.** The kit's document page: the backdrop
      or your cover across the top, the poster where a page's icon sits, the library and
      the review as property rows (the kit's rating, share link, confirm), the cover chosen
      in the kit's dialog.
- [x] **17 — Browsing on the kit.** Home, Discover, Search, Browse and recent reviews: the
      kit's pages, shelves of picture cards with a quick add, a collection layout with
      its toolbar for Browse, interactive cards for reviews, and its loading, empty and
      error states and Load more.
- [x] **18 — Settings and public pages on the kit.** Settings is the kit's settings page
      (account, public profile, appearance), deleting the account asks for a typed
      phrase; public reviews and profiles sit in the kit's top bar, a review as a
      document page, with the kit's loading, not-found and error states.
- [x] **19 — Audit sweep.** An independent read of every screen for anything hand-built
      the kit has: the editor's save state is the kit's SaveStatus with a retry, loads
      that failed say so (no longer passing for "nothing here"), loading regions are
      announced, filter chips and section descriptions come from the kit, and every
      screen fits a 390px column.
- [x] **21 — The kit's states.** Every screen and panel that loads one thing uses the
      kit's `useResource`: a late answer is dropped, a load is cancelled when the screen
      goes, and Try again reloads. Not found and failed are one `Missing` and `Failed`;
      loading is the kit's shapes (`DocumentLayout`, `Database` and `ShelfSkeleton`);
      counts and errors are worded by the kit's `formatCount` and `errorMessage`.
- [x] **22 — Home.** The continue-watching button names the episode it marks; Home asks
      about finished titles with no review, and shows what is planned.
- [x] **23 — Catalogue data.** A listed title carries its first-air date, TMDB score and
      votes, genres, overview and backdrop; "Because you watched" rows come from TMDB's
      recommendations for the library.
- [x] **24 — Discover as the catalogue's front page.** Read down the page, not across.
      It opens on one title large (the first list's #1, its still, overview and + Plan to
      watch), then sections parted by space, each with a coloured icon (airing green, top rated
      yellow, popular orange, coming blue, for you purple): each leads with its first
      title large, then the kit's RankedList numbered on from 2, with See all into
      Browse; two or three side by side on a wide screen. What it covers is chosen in a sheet that slides in (from the bottom on
      a phone): a type as tiles, then a country or series or films. Coming soon is dated
      by day; each kind ends with people's reviews of it. Browse sorts by Coming soon too.
- [x] **25 — The catalogue.** Browse becomes the whole of one kind as a ranked list in
      MyDramaList's manner (a still, the titles, label, year, country and score, genres and
      a line of story, and the library status or + Add) or as posters. Filters: kind,
      genres and themes (Romance, Historical, Revenge…, from TMDB's keywords), years,
      airing, score; sorted by popularity, score, newest or coming soon. On a phone the
      filters are a sheet behind one Filters button.
- [x] **26 — Search with the catalogue's tools.** The titles found by name as the
      catalogue's list or posters, narrowed by type, kind and years and ordered by match,
      score or date (over what was found: TMDB's search takes a name only; narrowed to a
      few, it fetches on by itself), and the people found apart, above them. Filters are a
      sheet on a phone.
- [x] **27 — ⌘K finds as well as jumps.** Typing in the picker searches TMDB too: titles
      with their poster, kind and year (and status, if in the library), and people. Enter
      opens one; Add, or ⌘↵, plans to watch it and leaves the picker open for the next.
- [x] **28 — The title page, redesigned.** A hero over the title's still (poster, names,
      facts, genres), then the library panel and story, seasons that open (each with its
      episodes: still, date, length, score, story, the watched ones ticked), the cast,
      each to their own page, who made it and its plain facts beside, and More like this.
- [x] **29 — People.** An actor's or director's page from a cast, a search or ⌘K: their
      photo, when and where they were born, their story, and their work as the
      catalogue's rows, each with the part they played, best known first, by series or
      films.
- [x] **30 — Add several at once.** Select in the catalogue, search, a person's work or
      More like this puts a tick box on every title not yet in the library; a bar counts
      them; Add opens three steps: which list, a look over what is going in (any can be
      taken out), and the adding, one after another, with what did not go in said.
- [x] **31 — Home, in Discover's manner.** The show most likely picked up again, large
      over its still with its next episode a press away; beside it the rest on the go,
      each with +1; what is finished but unreviewed and what is planned side by side;
      then Discover's airing lists. Vertical lists throughout.
- [x] **32 — A long Watching list in the sidebar.** The five shows touched last, the count
      beside the heading, the rest a press away (remembered), and past 25, the library.
- [x] **33 — Sign-in on the kit's panel.** The kit's SignInPanel, with Google's own mark
      and the reason a sign-in came back empty, in place of a hand-made button.
- [x] **34 — The rest of the pass.** Library and Reviews lose a heading that repeated the
      page's and give the words the room (a title in full, a verdict readable); the
      review page and Settings checked at a phone's width and a desktop's.
- [x] **35 — Settings worth opening.** You over a wall of your posters, your watching in
      figures and by kind; a live preview of how a public review is signed; the theme
      from drawings, every colour as a swatch beside a sample, how lists show at first.
- [x] **36 — No dead space.** Home's lists fill their room; a season is a page like its
      show's; a person stands over the still of their best known title.
- [x] **37 — One catalogue.** Search folds into the catalogue (in the sidebar now): a
      kind to browse, or a name typed in its field to find; emptying it browses again.
      ⌘K ends its finds with See all results. `/search` and `/discover/browse` still work.
- [x] **38 — Each season's own cast.** A season page lists its own cast, and a show of
      several seasons can show any one season's in place of the whole show's, so a
      season with a cast all its own (Nirvana in Fire's second) isn't buried.
- [x] **39 — What to review next,** under a short list of reviews.
- [x] **40 — The library by status.** A table of the kit's for each status, as
      MyDramaList lists a library, each with its own search, filter, sort and columns,
      and each title's poster; the board and posters views are gone.
- [x] **44 — A library worth reading.** A row opens a peek beside the list: status,
      episode, dates and your rating changed there (ADR-0018). Each list shows what it
      is read for: genres as coloured tags, airing or not, the share watched, your
      rating from red to green.
- [x] **45 — Finish dates you can set.** A completed title's finish is picked from a
      calendar, for what was watched before it was added here.
- [x] **46 — Completing with a dialog.** Choosing Completed opens a dialog that shows
      the title and takes the finish date, a rating and a note (ADR-0019). Ratings are
      given on a − / + stepper and shown as a tag, not stars; the status is one menu,
      ending in Remove from library.
- [x] **47 — The library on a phone.** One list at a time, a line a title, nothing off
      the side of the screen (ADR-0020).
- [x] **48 — Sort and filter on a phone.** The library's lines take the tables' sort and
      filter, over the same properties, and say how many of the list they leave.
- [x] **49 — Ratings out of ten.** In halves, as MyDramaList's and TMDB's scores are,
      given on a slider beside the score in its colour (ADR-0021).
- [x] **50 — A button for each filter.** The library's filters, sort and columns are the
      kit's new controls, after tablecn's; the status pills are one joined row with counts
      (ADR-0022).

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | no, `8080` | Listen port |
| `BUILD_VERSION` | no | Baked in at build time; reported by `/health` |
| `DATABASE_URL` | yes | Postgres connection string |
| `MIGRATIONS_DIR` | no, `./drizzle` | Where the migration SQL is |
| `PUBLIC_ORIGIN` | no, `http://localhost:5173` | Where browsers reach the app; source of every absolute URL, the OAuth redirect and the Origin check. Over `https` cookies get `Secure` and `__Host-` |
| `GOOGLE_CLIENT_ID` | for sign-in | Google OAuth web client |
| `GOOGLE_CLIENT_SECRET` | for sign-in | Its secret |
| `TMDB_READ_TOKEN` | for the catalogue | TMDB v4 read access token; never sent to the browser |
| `IMAGES_DIR` | no, `./.data/images` | Where uploaded pictures are kept; the volume in the cluster |

## Endpoints

| Method | Path | |
| ------ | ---- | - |
| GET | `/health` | Build version |
| GET | `/health/live` | Liveness |
| GET | `/health/ready` | Readiness; 503 while draining |
| GET | `/api/auth/google/start?return=/path` | Public. Redirects to Google |
| GET | `/api/auth/google/callback` | Public. Google redirects here |
| GET | `/api/auth/me` | The signed-in user |
| POST | `/api/auth/sign-out` | Ends this session |
| POST | `/api/auth/sign-out-everywhere` | Ends every session of this user |
| PATCH | `/api/profile` | `{ handle?, publicName? }`: the public side of an account |
| GET | `/api/public/people/{handle}` | Public. A profile and its published reviews |
| GET | `/api/public/people/{handle}/reviews/{slug}` | Public. One published review |
| GET | `/api/public/reviews?after=` | Public. The newest published reviews, 20 a page; `after` is the previous page's `next` |
| GET | `/api/public/titles/{tv\|movie}/{tmdbId}/reviews` | Public. Everyone's published reviews of one title |
| DELETE | `/api/auth/account` | `{ "confirm": "delete my account" }`: deletes the account and everything it made |
| GET | `/api/catalog/search?q=&page=` | TMDB search, films and shows only; 60 a minute per user |
| GET | `/api/catalog/{tv\|movie}/{tmdbId}` | A title and its seasons, through the Postgres cache |
| GET | `/api/catalog/{tv\|movie}/{tmdbId}/backdrops` | The title's stills, for a review's cover |
| GET | `/api/discover?rows=` | Discover rows, cached for everyone; all of them, or those named |
| GET | `/api/discover/browse?kind=&genres=&themes=&from=&to=&airing=1&rating=&sort=&page=` | A page of one kind, filtered; `themes` (up to 3: romance, historical, revenge…) are TMDB keywords looked up by name; 60 a minute per user |
| GET | `/api/discover/genres?type=tv\|movie` | TMDB's genres for that type, less kids, news, reality and talk |
| GET | `/api/discover/for-you` | "Because you watched" rows: TMDB's recommendations for the two titles most recently watched or finished, less what the library has |
| POST | `/api/images` | Multipart `display`, `thumb` (JPEGs ≤ 1 MiB, ≤ 64 KiB), `width`, `height` |
| GET | `/api/images/{id}[/thumb]` | A picture: to its owner, or to anyone when its review is public; 404 otherwise |
| GET | `/api/library?status=` | Your entries, most recently changed first, each with its genres, runtime and your review's rating |
| GET | `/api/library/{tv\|movie}/{tmdbId}` | `{ entry }`, null when not in your library |
| PUT | `/api/library/{tv\|movie}/{tmdbId}` | `{ status, progress?, finishedAt? }`: add, change status, set an episode, or give a completed title's finish (ISO 8601 with an offset) |
| POST | `/api/library/{tv\|movie}/{tmdbId}/next` | One more episode watched |
| DELETE | `/api/library/{tv\|movie}/{tmdbId}` | Remove from your library |
| GET | `/api/reviews` | Your reviews, newest first |
| GET | `/api/reviews/{tv\|movie}/{tmdbId}` | Your reviews of one title: the whole, then seasons |
| GET | `/api/reviews/{tv\|movie}/{tmdbId}/review?season=` | `{ review }`, null if not written |
| PATCH | `/api/reviews/{tv\|movie}/{tmdbId}/review?season=` | `{ rating?, verdict?, header?, visibility? }`; a rating is 0.5 to 10 in halves, or null; a header is `{ imageId }`, `{ backdropPath }` or null; publishing needs a handle |
| PUT | `/api/reviews/{tv\|movie}/{tmdbId}/review/body?season=` | `{ blocks, revision }`; 409 with the stored review if `revision` is stale |
| DELETE | `/api/reviews/{tv\|movie}/{tmdbId}/review?season=` | Delete that review |

Every other `/api/*` path needs a session, and every non-GET needs `Origin` equal to
`PUBLIC_ORIGIN`.

## Local development

Needs Postgres (see Testing) and `.env.local` holding `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET` and `TMDB_READ_TOKEN`. The Google client lists
`http://localhost:5173/api/auth/google/callback` as a redirect URI, so the browser uses
Vite on :5173, which proxies `/api` to the server on :8080.

```bash
export DATABASE_URL=postgres://medialogue:dev@localhost:5432/medialogue
npm run build && node dist/migrate.js
npm run dev        # API on :8080, reads .env.local
npm run dev:web    # open http://localhost:5173
```

The production bundle and image:

```bash
npm run build && npm start
docker build --platform linux/amd64 --target production -t medialogue:local .
```

## Testing

```bash
npm test
npm run typecheck
```

Database tests skip without `DATABASE_URL`; CI always runs them. Locally:

```bash
docker run -d --name medialogue-pg -p 5432:5432 -e POSTGRES_USER=medialogue \
  -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=medialogue postgres:18-alpine
export DATABASE_URL=postgres://medialogue:dev@localhost:5432/medialogue
npm test
```

A schema change needs its migration: `npx drizzle-kit generate --name <what>`. CI fails
when the schema and `drizzle/` disagree.

## Deployment

Push to `main`. CI builds an immutable `sha-` tagged image and commits that tag into
the chart; Argo CD syncs it and Kubernetes rolls it out behind readiness probes.
Nothing is deployed by hand.

`/health` reports the build it was compiled from, so a deploy is observable:

```bash
curl -s https://medialogue.nandan-hl.dev/health
# {"status":"ok","version":"sha-a1b2c3d"}
```

Bootstrap and rollback are in [`DEPLOY.md`](./DEPLOY.md). Conventions live in
[`CLAUDE.md`](./CLAUDE.md); architecture in [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

Film and TV data from [TMDB](https://www.themoviedb.org). This product uses the TMDB
API but is not endorsed or certified by TMDB.
