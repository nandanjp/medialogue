# ADR-0016 — The interface is the kit's package, redesigned on it

**Status:** Accepted · 2026-12-05 · amends ADR-0009, ADR-0015

## Context
ADR-0009 brought the UI kit in by copying it into `web/src/ui`, `editor` and `lib`.
The copies drifted (`input.tsx` by over four hundred lines), and the screens were
built from a handful of the kit's parts with the rest made by hand: blank loading
states, custom tables, a hand-built shell. The kit is now published as
`@kujoforall/paper-ui`, with a sidebar app, document and collection layouts, a
database with table, board, gallery and list views, and the states and dialogs
every screen needs. Endgame, vault and triptrack have moved onto it.

## Decision
Medialogue depends on `@kujoforall/paper-ui`, pinned to an exact version, and its
interface is rebuilt on it, screen by screen, in steps 13 to 19:

- Step 13 swaps the copy for the package: components, the editor (the spoiler is
  the kit's `spoilerBlock`), helpers, the stylesheet and the theme. The theme keeps
  its key, `medialogue-theme`; `/theme-init.js` is generated from the kit's
  `themeInitScript` at build, still a file because the CSP allows scripts from
  this site only.
- Later steps take each screen onto the kit's layouts and parts. The library and
  the reviews become the kit's database views.

What stays this app's own is what only it has: the title label (anime, K-drama…),
the poster, the review card, the cover picker, upload and image preparation, the
library keys and the TMDB credit.

## Consequences
- A kit fix reaches this app by changing one version number, and a kit change can
  no longer be made here. Something this app needs that the kit lacks goes into the
  kit first.
- The library table loses its inline "next episode" button and progress bar, since
  the kit's database cells are generic. Progress shows as text there; the next
  episode is a press on Home and on the title page.
- Seven dependencies that only the copy used (Radix parts, `class-variance-authority`,
  `clsx`, `tailwind-merge`) leave `package.json`.
