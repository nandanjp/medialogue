# ADR-0003 — Hono on Node, Drizzle, and a Vite React SPA served by the same process

**Status:** Accepted · 2026-12-03

## Context
Three stacks were real. `triptrack` already runs Hono + Drizzle + Postgres with a Vite
SPA and multiple accounts. `endgame` runs Next.js, which would give server rendering
for public review pages later. A Go API would use the least memory per pod but would
share no code with the siblings.

The owner's priority is a genuinely nice interface delivered soon, on components that
already exist. The first public pages (step 8) are a long way off.

## Decision
Node 24 with native TypeScript type stripping, Hono for HTTP, Drizzle over the
`postgres` driver, zod at every boundary. The interface is React 19 built by Vite
with Tailwind v4, served as static files by the same Hono process. Tests use
`node --test`. The server is bundled with esbuild into `dist/`.

## Consequences
- Most of `triptrack`'s server scaffolding — config, health, graceful shutdown,
  migrator, the esbuild script — and its editor and kit can be copied and owned.
- **One image ships both halves**, so API and SPA cannot skew, but they also cannot
  scale or deploy independently. At 1,000 users that does not matter; on a CDN-fronted
  cloud deployment the static files would want to move to the CDN.
- **No server rendering.** Public review pages (step 8) are a client-rendered SPA
  route, so link previews in chat apps show nothing useful unless the server injects
  Open Graph tags into `index.html` for those routes. That is owed in step 8.
- **Type stripping forbids `enum` and parameter properties.** Statuses and kinds are
  union types or `const` objects, as in `triptrack`.
- TypeScript 7 and Vite 8 are young; the siblings run them without trouble, which is
  the only evidence.
