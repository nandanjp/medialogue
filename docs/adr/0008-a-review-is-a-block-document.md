# ADR-0008 — A review is a block document, private until its author publishes it

**Status:** Accepted · 2026-12-03

## Context
The point of the app is reviews worth writing: long, structured, with spoilers kept
out of sight, illustrated with stills and clips. Markdown is easy to store and
unpleasant to write in on a phone. A structured form compares well across titles
and forbids anything it did not foresee. The kit's document editor, already used in
`triptrack` and `endgame`, writes documents as JSON and has every block a review
needs.

Reviews belong to one user but some will be read by others, so visibility is part of
the model from the first table, not bolted on.

## Decision
- A review has a **rating** (0.5–5 in halves, optional), a **verdict** (one line,
  optional), an optional **header image** and a **body**: an ordered tree of blocks
  stored whole as `jsonb`.
- **The body uses the kit's whole block set**: paragraph, headings 1–3, bulleted,
  numbered and to-do lists (nesting), quote, divider, image, video (YouTube or
  Vimeo) and link card — plus one block of our own, **spoiler**, a collapsed block
  whose children stay hidden until pressed. Rich text spans as the kit defines them.
- Images are stored as in ADR-0010; an image block names an uploaded image by id or
  holds an `https` URL. Until uploads arrive it holds only the URL, and a link that
  stops working shows "This picture couldn't be loaded" rather than an empty sliver. Video and link blocks hold a URL, checked with the kit's
  `lib/embed` rules on the server as well as in the browser.
- The body is **validated with a zod schema on every write** and rendered as React
  elements. It is never stored or rendered as HTML. Only `https:` URLs are accepted
  anywhere in it.
- **One review per user per title, plus at most one per user per season.** Uniqueness
  is enforced by the database.
- `visibility` is `private` (default) or `public`. Public reviews are readable
  signed out from the public-reviews step.
- The editor is copied from `triptrack` (the newest copy) and owned, with the
  spoiler block added. *(Superseded by ADR-0015: the editor is now `notion-ui`'s,
  and the spoiler its `spoilerBlock` extension.)* A spoiler holds any blocks (lists hold only list items);
  Enter on its line starts what it hides, Enter on an empty last line inside it
  steps out, Tab nests the block below into it, `!! ` makes one.
- **Every block can be reached and removed from the keyboard, as in Notion.**
  Pictures, videos, link cards and dividers have no caret, so they are *selected*:
  by a click, by the arrows (which leave a block from anywhere on its first or last
  line), or by Backspace at the start of the line below — which first removes that
  line if it is empty. A selected block goes with Backspace or Delete; Enter starts
  a line below it. Inserting one leaves it selected, so Enter goes on writing.
  Opening a picture moved from a click to its menu, because a click selects.
- The body (`PUT …/body`, with its revision) and the rating and verdict
  (`PATCH`, last write wins) are saved separately: a rating changed in one tab
  never turns a long edit in another into a conflict.

## Consequences
- **A document is saved whole.** Two tabs editing one review: last write wins. An
  `updated_at` check refuses a stale save rather than merging.
- **Searching inside review text needs extracting it**, since it is JSON. A generated
  plain-text column with a full-text index is the likely answer when discovery needs
  it.
- **The block schema is a contract with every stored review.** Adding a block type is
  additive; changing or removing one needs a data migration.
- **Spoiler blocks hide text in the interface only.** The text is in the API response,
  so they protect readers from accidents, not from intent.
- **Embedded video and web pictures are fetched from third parties by readers'
  browsers**, so a public review can tell YouTube, Vimeo or any image host who read
  it. YouTube's no-cookie domain narrows that; it does not remove it.
- Link cards show only what the author typed: no server-side unfurling, so no
  fetching of arbitrary URLs from inside the cluster.
- Making a review public exposes the author's display name with it. The visibility
  control has to say so.
