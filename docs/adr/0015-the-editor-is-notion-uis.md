# ADR-0015 — The review editor is notion-ui's, with the spoiler as a kit extension

**Status:** Accepted · 2026-12-05 · amends ADR-0008, ADR-0009

## Context
The editor began as `triptrack`'s, copied and owned (ADR-0008), with a spoiler
block added. Fixing it so every block can be reached and removed from the
keyboard (PR #15) showed the cost of that arrangement: the same editor lived in
two apps and the fix reached one. The owner asked for the editor to live in the
kit, `notion-ui`, with app-specific blocks as part of the kit's design rather
than forks of it.

## Decision
- **The editor is the kit's** (`notion-ui` `components/editor`), copied into
  `web/src/editor/` like every other kit component, with its libraries in
  `web/src/lib/` (`document`, `rich-text`, `rich-text-dom`, `tree`, `embed`).
  medialogue no longer has an editor of its own.
- **The spoiler is the kit's `spoilerBlock`**, a `BlockExtension`. The kit took
  medialogue's spoiler as its first extension and its worked example.
- **What stays medialogue's** is `components/review-editor.tsx`: saving whole with
  a revision, the conflict banner, the flush on leaving (ADR-0008); uploads through
  the browser resizer (ADR-0010); and the https-only rule for links, given to the
  kit as `checkLink`.
- **Stored reviews do not change.** Reviews keep `imageId` / `url` for pictures;
  `lib/review-blocks.ts` converts at the edge to the kit's `src` / `ref` and back.
  Every other block, the spoiler included, has the same shape on both sides.
- **The read-only side is the kit's `DocumentView`** with the same extensions, so
  the public page and the editor agree on what a spoiler is.
- **The server checks videos by the kit's rule.** `src/lib/embed.ts` is the kit's
  `embed.ts`, shared by the server and the editor (`web/src/lib/embed.ts`
  re-exports it), so what the editor offers and what the server accepts cannot
  drift.

## Consequences
- **A fix to the editor is made in the kit first**, then copied in; changes made
  only here will be lost at the next copy. The kit's `STATE.md` records what moved.
- **Two shapes for a picture**, joined by one conversion. A bug there would corrupt
  saved reviews, so it has round-trip tests (`test/review-blocks.test.ts`).
- **The kit's video rule is stricter** than the one it replaced: an id must be six
  or more characters, and `music.youtube.com` and start times are understood. A
  video saved under the old rule with an odd id would now be refused on its next
  save. None exist in production.
- **The kit's `EditableText` understands page mentions** (`span.page`); reviews
  never contain them, and the server's schema would refuse one.
- `ImageBlock`, `VideoBlock`, `LinkBlock`, `HandleRow`, `CommandMenu`,
  `Checkbox` and `EditableText` were re-copied from the kit and replace the copies
  that came from `triptrack`.
