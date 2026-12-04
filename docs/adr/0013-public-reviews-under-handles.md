# ADR-0013 — Public reviews live under handles, and the server writes their previews

**Status:** Accepted · 2026-12-04

## Context
Step 9 makes a review readable by anyone with its link, and lists a person's public
reviews on a page of their own. Both need addresses, a name to sign with, and a
shared link that previews properly in a chat app. Opaque ids (`/r/8f3a…`) were the
other choice: nothing to choose or police, but ugly to share. The owner chose
handles, and a display name they choose over Google's.

## Decision
- **A handle** is chosen before the first publish, suggested from the person's
  first name: 3–30 lowercase letters, digits or `_`, starting with a letter, unique,
  not one of the app's own words. A profile is `/@handle`.
- **A review's address** is `/@handle/<title in words>-<kind><TMDB id>[-s<season>]`,
  e.g. `/@nandan/crash-landing-on-you-tv94796`. Only the end is read back, so a
  title TMDB renames keeps its link.
- **What is public about a person** is their handle, the name they chose, and
  their published reviews. Never their Google name, picture or email. Their profile
  shows an initial, not a photo.
- **Publishing** is a `visibility` on the review, `private` by default, set from
  the writing page. `published_at` is stamped each time it goes public.
- **One module reads for the public**, `src/public/store.ts`, and every query in it
  requires `visibility = 'public'` and an author with a handle and name. A private
  review and a missing one are the same 404.
- **Pictures** of a published review are readable signed out; unpublishing takes
  them back at once, since every read is checked.
- **Link previews** are written by the server: requests for `/@…` get `index.html`
  with Open Graph and Twitter tags for that review or profile, escaped, because
  crawlers do not run the SPA (ADR-0003). An address with nothing public behind it
  gets the plain page.
- Public pages have their own frame: no sidebar, a way to sign in, spoilers closed.

- **Reviews from other people** (step 12) read through the same module: a feed of
  every published review, newest first, and a title's published reviews on its
  page with the average of their ratings. The feed pages from where the last page
  ended — publication time, then review id — not by offset: new reviews do not
  shift a page under the reader, and two published in the same instant are never
  split across pages and skipped (measured: without the id, 5 of 25 were).

## Consequences
- **Handles can be squatted and are first come.** There is no reclaiming, renaming
  history or redirect from an old handle; changing it breaks every shared link.
- **Each public page load is two or three queries** and, for the preview, a read of
  `index.html` cached in memory. A cached copy goes stale only across a deploy,
  which restarts the process.
- **The feed is everyone's, unfiltered and unranked.** At a thousand people it
  is a stream, not a selection; following people or ranking would be the next step
  if it grows past reading.
- **No moderation.** Anything a person publishes is up under their handle until
  they take it down or delete their account. Reporting is outside this app for now.
- **A published review's pictures are fetchable by anyone who has their URL**,
  including after the link was shared and the review unpublished — the browser
  caches it for its owner's private use only (`private, immutable`), but a copy
  someone saved stays saved.
- **Unicode titles** lose their words in the slug (`기생충` → `movie496243`): the
  readable part is ASCII only.
- The preview's `og:image` for an upload is this site's own URL, so a crawler's
  fetch of it is an ordinary public image read.
