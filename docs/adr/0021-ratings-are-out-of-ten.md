# ADR-0021 — Ratings are out of ten, given on a slider

**Status:** Accepted · 2027-01-02 · amends ADR-0019

## Context
Ratings were half stars out of five, so ten steps in all. MyDramaList, which this
library was moved from, scores out of ten in halves, twenty steps: of 178 scores there,
107 end in a half (8.5 more than any other) and have no place on a five-star scale.
TMDB's scores, shown beside titles all over the app, are out of ten as well, so a
"★ 4.5" and a "★ 8.3" on one page meant different things. And the − / + stepper of
ADR-0019 took nine presses to say 4.5.

## Decision
- **A rating is 0.5 to 10 in halves,** in the API and on every screen. The column keeps
  halves as whole numbers as before, now 1–20; the migration doubles what was there, so
  4.5 of 5 becomes 9 of 10.
- **It is given on a slider,** the kit's, with the score large beside it in a box that
  goes from red to green. All the way left, or Clear, is unrated. MyDramaList's own form,
  five stars with the number beside them, was offered and turned down by the owner.
- **Where it is only shown** it is the same tag as before, in the box's colours: green
  from 8.5, blue from 7, yellow from 5, orange from 3, red below.

## Consequences
- While a new version rolls out, a pod of the old one reads the doubled ratings as
  stars, out of range, for the seconds both are up.
- Going back to the version before needs the ratings halved by hand, and an 8.5 would
  not survive it.
- A library filter on a rating saved in a browser keeps its number: "is 4.5" used to be
  nearly the best there was and is now below the middle.
- Link previews of published reviews that were already unfurled elsewhere still show
  stars out of five.
