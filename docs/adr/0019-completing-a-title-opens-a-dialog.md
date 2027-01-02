# ADR-0019 — Completing a title opens a dialog

**Status:** Accepted · 2027-01-02 · amends ADR-0018 · the stepper gave way to ADR-0021's slider

## Context
Marking a title completed saved at once, and its finish date, rating and a word about
it were three more places to go. Ratings were given on stars, where a half is half a
star's width on a phone. The status was a menu with a lone ✕ beside it, which read as
"cancel" and meant "remove from the library".

## Decision
- **Choosing Completed asks first,** on the title's page and in the library's peek,
  which share a panel. A dialog shows what is being completed (poster, names, kind,
  year, episodes, genres) and takes the finish date (today), a rating and a note.
  The rating and note can be left empty; Cancel changes nothing.
- **A show that completes itself** on its last episode is already saved, so the same
  dialog comes after it, and closing it leaves the show completed. Home's +1, adding
  several at once and the table's status cell open no dialog.
- **The note is the review's verdict,** and the rating the review's. Both empty, no
  review is made. An earlier review's are filled in, and only what changed is sent.
- **Ratings are given on a stepper:** the kit's `NumberInput` with − and +, 0.5 to 5 in
  halves, 0 being unrated. Where a rating is only shown it is the library table's tag.
- **The status is one menu:** the statuses, then Remove from library, which still asks.

## Consequences
- A note stops at the verdict's 200 characters; anything longer is written in the review.
- On a published review, a note or rating changed here changes what everyone reads, so
  the dialog says so.
- Two requests, the entry and then the review. If the second fails the title is completed
  without its note; the dialog stays open to try again.
- A rated title counts as reviewed, so it leaves "Write about these next" (as ADR-0018's
  ratings in the peek already did).
