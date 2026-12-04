# ADR-0011 — The library is a table filtered by status chips

**Status:** Accepted · 2026-12-04

## Context
The first library page was a row of tabs, one per status, over a poster grid. The
owner found tabs dated and wanted the rich tables built in `endgame`: one place that
shows everything about every title at once.

`endgame`'s tables turned out to be hand-written `<table>`s on a 40-line primitive
(`Table`, `Th`, `Td`, `ClickableRow`) with a badge-triggered `SelectMenu` for editing
in place, and filter chips with counts instead of tabs. The kit's sibling project
`tablecn` (TanStack's data table) was the alternative: column definitions, sorting,
faceted filters and column visibility, at the cost of `@tanstack/react-table` and
shadcn's popover, command and select, which this app does not have.

## Decision
- **One table, every title.** Columns: poster, title (label and year beneath),
  status, progress (S·E, a meter, "next episode"), year, started, finished, updated.
  A row opens the title; the status badge changes the status in place.
- **Sortable headers**, hand-written (`components/library-table.tsx`): titles and
  status sort ascending first, dates and progress descending; empty values last.
- **Grouped by status** under heading rows whenever more than one status is
  showing, unless sorting by status already orders them.
- **Status chips with counts replace the tabs.** Several can be on at once; the
  choice lives in the address (`/library?status=watching,completed`). A title filter
  and an "n of m · Clear filters" line sit with them.
- **Columns give way to the table's width** (container queries), not the window's;
  on a phone progress moves under the title.
- **Posters remain as a second view**, switched by a two-button control and
  remembered per browser.
- Primitives copied from `endgame`: `ui/table.tsx`, `ui/select-menu.tsx`,
  `ui/animated-height.tsx`. No TanStack.

## Consequences
- **Two more copied kit files**, with a fix the kit and `endgame` lack:
  `ClickableRow` ignores clicks that did not happen inside its own DOM. React
  carries clicks up from portals, so choosing in a menu opened from a row also
  "clicked" the row and opened the title. `endgame`'s items block has the same shape
  and likely the same bug.
- **Sorting, filtering and grouping run in the browser** over the whole library,
  fetched at once. Fine for hundreds of titles; thousands would want paging or a
  server-side sort, and the table has no virtualisation.
- **No column hiding, reordering or resizing**, and no saved views. `tablecn` has
  those; adopting it later means its dependencies and rewriting the cells as column
  definitions.
- The `Segmented` tabs copied for the first version are gone.
