# ADR-0018 — A library row opens a peek

**Status:** Accepted · 2026-12-07 · amends ADR-0017

## Context
ADR-0017 had a library row open the title's page, so changing anything but the status
(an episode, a rating) meant leaving the list and coming back. The table also said
little: the status column repeated its list's heading, and most rows had the same
kind and the same "updated" day, so the columns that differed were the name and the
poster.

## Decision
- **A row opens a peek:** the kit's sheet, beside the list. It holds what the title
  page's library panel holds (status, episode, the dates, remove) and your rating of
  the whole title, and links to the title page and your review.
- **A library entry carries more:** the title's genres and runtime, and your own
  review of the whole title (`{ rating }`, or null when not written). Only this
  person's review counts; a season's review does not.
- **Each list shows the columns it is read for,** as coloured tags where the kit
  allows: Watching its progress (with the share done) and whether it is airing;
  Plan to watch its genres, episodes and year; Completed your rating, coloured red
  to green, and when you finished. The status column starts hidden. The rest are a
  press of the columns menu away.
- **A row shows two genres at most,** Drama left out when there are others; the peek
  lists them all.
- **A table's spare room is shared by its columns.** The kit gives it all to the
  title column, so on a wide screen a name would sit in half the table. The page
  measures the table and widens every column but the poster in proportion to its
  width; the widths the reader sets are what is kept. Every list's defaults come to
  940px, so on a laptop nothing is stretched.

## Consequences
- Rating in the peek writes a review: a title rated here has a review with no words,
  which then shows on the Reviews page and in "What to review next" as written.
- The arrangement starts again under a new key: anyone who hid or widened columns
  will find the new defaults.
- Filtering the table by genre sees only a row's two shown genres: a Drama-and-Comedy
  title is not found under Drama.
- A long name is cut short at 240px on a laptop; the peek has it whole.
- Stretching widens the kit's columns from outside it: a kit that shares spare room
  itself would make that code go.
- Genre colours are a fixed map of TMDB's names; a genre TMDB adds later is grey
  until it is added.
- TMDB leaves the episode runtime out for many newer shows, so the runtime is a fact
  in the peek, not a column, where a gap would read as a hole.
