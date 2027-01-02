# ADR-0020 — The library on a phone is one list of lines

**Status:** Accepted · 2027-01-02 · amends ADR-0017 · sort and filter added in step 48

## Context
The library is a table for each status (ADR-0017). On a phone a table shows its poster
and title, with every other column off the right edge, so reading a title's progress or
rating meant scrolling sideways. Each table also brings its view tab, search, filter and
sort, about 190px before its first row, and five of them stack, so reaching the last
list meant scrolling past the tools of the other four.

## Decision
- **Under the kit's phone width (48rem) the tables are not drawn.** One status is shown
  at a time, and the status chips, which jump to a table on a wide screen, switch lists.
  The first list with anything in it is open, or the one the address asks for.
- **A title is a line:** its poster, its name, then what that list is read for (where
  you are for Watching, On hold and Dropped; year, episodes and length for Plan to
  watch; the finish date for Completed), then one row of tags: rating, Airing, kind,
  two genres. Nothing wraps or scrolls sideways; tags past the edge are cut.
- **A press opens the peek** (ADR-0018), which has everything else and every control.
- **The table's sort and filter stand above the open list,** with its search: the kit's
  own buttons, over the same properties, kept under the same key as that list's table.
  They start as the tables do, newest first, Completed by its finish. The first version
  had the search alone, and a list of 174 finished titles was missed without the rest.

## Consequences
- A phone has no choice of columns, and no tabs: a second view made on a wide screen in
  the same browser is not offered, only the first is shown and arranged.
- Arrangements are kept in the browser (ADR-0017), so what is sorted on a laptop is not
  how a phone shows it.
- Sorting by something a line doesn't show (episodes, started) orders the list without
  saying why.
- The line's facts are chosen here in code, a second place beside each table's columns
  that says what a list is read for; a new column does not reach the phone by itself.
- A tablet held upright (under 48rem) gets the phone's lists.
- All lists at once, the page's lead ("a list for each status"), is a wide-screen thing.
