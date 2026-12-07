# ADR-0017 — The library and the reviews are the kit's databases

**Status:** Accepted · 2026-12-05 · supersedes ADR-0011 · a library row opens a peek since ADR-0018

## Context
ADR-0011 made the library a hand-built table, grouped by status and filtered by
status chips, with a poster grid beside it; the reviews were a second hand-built
table. The kit (`@kujoforall/paper-ui`) has a database: views of one set of rows
(table, board, gallery, list), each with its own filter, sort and shown
properties. It could not hold rows an app owns, so it gained read-only and
required properties, a way to go without New, and a gallery card shape for
posters (paper-ui 0.4).

## Decision
- **Library:** a kit `Database` with a table, a board by status and a gallery of
  posters (portrait cards).
  - Every property is read-only but the status, which is required. Changing it, in
    a cell or by dragging a card to another column, saves it.
  - A row opens the title's page.
  - `/library?status=…` (the sidebar's Watching) shows those statuses until the
    filter is changed.
- **Reviews:** the same, with a table, covers and a list.
  - The rating, the verdict and who can read the review are edited in place and saved.
  - A row opens the review.
- Each set of views is arranged by the reader and kept in their browser.
- Every change to the library is announced, so the sidebar and ⌘K follow at once.

## Consequences
- The library table has no "next episode" button or progress bar: the kit's cells are
  generic, so progress is text ("S1 · E3 · 3 of 16"). The next episode is a press on
  Home and on the title page.
- Views live in the browser, not the account: another device starts from the
  defaults. Moving them to the server is a table and two routes when it matters.
- The reader can add views, hide properties and filter by anything, which the chips
  never allowed; it is also more to learn than five chips.
