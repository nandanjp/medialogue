/**
 * Public addresses: handles and review slugs. Shared with the SPA, so it
 * imports nothing but types.
 */
import type { CatalogKind } from "../catalog/shared.ts";

export const MAX_PUBLIC_NAME = 60;

/**
 * Words a handle cannot be, because the app uses them or a reader would take
 * them for the app speaking.
 */
const RESERVED = new Set([
  "about", "admin", "api", "app", "help", "home", "library", "login", "logout", "me", "medialogue",
  "moderator", "new", "people", "privacy", "public", "review", "reviews", "search", "settings",
  "signin", "signout", "staff", "support", "system", "terms", "title", "titles", "tmdb", "user", "users",
]);

/** Why `handle` cannot be one, or null when it can. Handles are compared lowercase. */
export function handleProblem(handle: string): string | null {
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(handle)) return "A handle is 3 to 30 lowercase letters, digits or _, starting with a letter.";
  if (RESERVED.has(handle)) return "That handle is reserved.";
  return null;
}

/** A first suggestion from a name: "Nandan Patel" → "nandan". */
export function suggestHandle(name: string): string {
  const first = name.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().split(/\s+/)[0] ?? "";
  const cleaned = first.replace(/[^a-z0-9_]/g, "");
  const base = /^[a-z]/.test(cleaned) ? cleaned : `watcher${cleaned}`;
  return base.slice(0, 30).padEnd(3, "0");
}

const words = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/**
 * A review's address under its author: the title in words for people, then the
 * kind, TMDB id and season, which are what identify it. Only the end is read
 * back, so a renamed title still resolves.
 */
export function reviewSlug(name: string, kind: CatalogKind, externalId: number, season: number | null): string {
  const key = `${kind}${externalId}${season === null ? "" : `-s${season}`}`;
  const readable = words(name);
  return readable === "" ? key : `${readable}-${key}`;
}

export function parseReviewSlug(slug: string): { kind: CatalogKind; externalId: number; season: number | null } | null {
  const m = /(?:^|-)(tv|movie)(\d{1,10})(?:-s(\d{1,4}))?$/.exec(slug);
  if (m === null) return null;
  const season = m[3] === undefined ? null : Number(m[3]);
  return { kind: m[1] as CatalogKind, externalId: Number(m[2]), season: season === 0 ? null : season };
}

export type PublicAuthor = { handle: string; name: string };
