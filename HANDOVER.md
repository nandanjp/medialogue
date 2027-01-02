# Hand-over: steps 46 and 47

A plan from a cloud session. No code has been written yet, and nothing is tested.
Delete this file in the first commit of real work, so it never reaches main.
ADR-0019 on this branch holds the decisions; this is the detail for building them.

## Found in the code
- "paper-kit" is taken to be `@kujoforall/paper-ui`, pinned 0.10.0. Nothing in 0.10.0,
  0.11.0 or its main is named "rating stepper"; the kit's stepper is `NumberInput` with
  `steppers`, already used for episodes in `library-panel.tsx`. No upgrade is needed.
  If another component was meant, ask.
- Stars that take a rating: `library-peek.tsx`, `ReviewPage.tsx`. Stars that only show
  one: `Public.tsx` (2), `review-card.tsx`, `reviews-panel.tsx`, `community-panel.tsx`,
  `sign-in-scene.tsx`, and hand-made ones in `Settings.tsx` and `review-nudge.tsx`. The
  library table shows a rating as a coloured tag already (`RATINGS`, `lib/library-facts.ts`).
- The finish date shows no year: the kit's `DayLabel` drops it under 10rem and the picker
  is `w-48`. About `w-56` fixes it.

## Step 46 (this branch)
1. **RatingStepper:** step 0.5, min 0, max 5, "of 5" after it. 0 is unrated (null), shown
   empty. Round typed values to halves and ignore an unchanged one. Where it saves by
   itself (peek, review page), one save about 600 ms after the last press, flushed on
   leaving; in the dialog it reports at once.
2. **Shown ratings:** the library's tag in place of stars. Drop the nudge's five stars; its
   Review button does the same.
3. **Status:** one menu, the statuses, a line, then a red Remove from library that still
   asks first. The lone ✕ goes.
4. **Completed, chosen on the title page or in the peek** (one panel): a dialog before
   anything is saved. Poster, name, original name, kind, year, episodes, genres, and that
   every episode is marked watched; then finish date (today), rating, note. Rating and
   note are optional; Cancel changes nothing. An earlier review's rating and note are
   filled in and only what changed is sent. Save the entry, then the review; if the review
   fails, stay open with the error. Both empty makes no review. Today left as it is, on a
   title not yet completed, sends no `finishedAt`, so the server's own rules apply.
5. **Completed by its last episode:** saved already, so the dialog comes after, and closing
   it keeps the show completed. Home's +1, bulk add and the table's status cell open none.
6. **Note:** the review's verdict. If that review is public, the dialog says so.
7. The title page's review panel and the peek refresh after the dialog.

## Step 47 (stacked on 46, a suggestion that can stay unmerged)
Under 40rem the library shows one status at a time, chosen by the chips, as rows: poster,
title on up to two lines, then that list's own facts (completed: rating, finish date;
watching: progress, airing; planned: genres, episodes, year). Search, Sort and Filter stay
above and use the same saved view (the kit's `applyView`). A row opens the peek. No
sideways scrolling. The table stays from a tablet up. Amends ADR-0017 and 0018.

## Check
Typecheck; tests against a local Postgres; 390px and desktop, light and dark; never the
live site's data. Pictures of the rating, the dialog, the status menu, and the library on
a phone as it is and as proposed. Ask before `npm ci` if `node_modules` is missing or stale.

To put to the owner: the note being the 200-character verdict, and the phone library.
