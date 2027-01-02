# ADR-0022 — A filter is a button of its own

**Status:** Accepted · 2027-01-02 · amends ADR-0017 and ADR-0020

## Context
Filtering a list meant opening Filter, adding a filter, choosing a property, a
condition, then one value from a plain menu, and doing it again for a second genre.
Nandan found it "very clunky and not modern at all", and the row of status pills dated,
and pointed at tablecn.com's controls as the ones to have, built in the kit.

## Decision
- **Each property has its own filter button** (the kit's FilterBar): ⊕ and its name opens
  its options with how many titles each has, a span on a slider, or a span of days. Once
  set, the button says what is chosen and ⊗ clears it. The columns a list shows are the
  filters it offers; the rest wait under More. The phone's lists have the same.
- **The statuses are one joined row with counts.** On a wide screen it shows all the lists
  or one (`/library?status=`), where the pills scrolled down to a table. On a phone it
  switches the open list, and only the chosen status keeps its name.
- **A status is an icon in its colour,** in an outlined pill where it stands alone.
- **A rating and a year are numbers to the table,** so they are filtered by a span ("★ 8.0
  and up") rather than by ticking each value.

## Consequences
- "Is not" and "is empty" can no longer be asked. A filter saved that way still works and
  is shown in words, to be cleared.
- A year filter saved as text ("contains 2024") no longer narrows; clear it once.
- On a phone an unchosen status is its icon and count, its name only for a screen reader.
- Discover's and Search's filters keep their menus: their state is the address, and they
  are asked of TMDB, not of rows at hand.
