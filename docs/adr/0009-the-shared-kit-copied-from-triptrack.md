# ADR-0009 — The shared Notion kit, copied in from `triptrack`

**Status:** Accepted · 2026-12-03

## Context
`endgame`, `vault` and `triptrack` share one look: the Notion-idiom kit
(`~/projects/components/ui`), copied into each app. `triptrack` holds the newest copy —
it took `endgame`'s refinements and added the kit's pickers (its ADR-0012, ADR-0017).
The owner wants this app to look like a product, consistent with its siblings, and to
not rebuild components that already exist.

## Decision
Copy the kit's stylesheet and components from `triptrack` into `web/src/ui` and
`web/src/styles.css`, taking only what a screen uses as each step needs it. App
compositions live in `web/src/components`. Same shell: a collapsible sunken sidebar,
a breadcrumb bar, the light/dark toggle and colour themes.

## Consequences
- **A sixth copy of the kit.** A fix here reaches no other app and nothing checks they
  agree. Packaging the kit would fix that and is a separate project.
- No `npx shadcn add`; new components are copied from the kit or written in its idiom.
- **Posters are new to the kit.** Image-led cards and grids are this app's own
  compositions and the first place it will look different from its siblings.
- Inherits `triptrack`'s picker trade-offs: no native date wheel on phones.
- The document editor and its parts come from the kit itself (ADR-0015).
- The table primitives come from `endgame` instead, which has them and `triptrack`
  does not (ADR-0011).
