import { recommendations } from "../catalog/tmdb.ts";
import { listEntries } from "../library/store.ts";
import type { ForYouRow } from "./shared.ts";

/** Rows asked for at once: the titles most recently watched or finished, each its own "Because you watched". */
const SEEDS = 2;
/** A row needs enough left, once the library is taken out, to be worth showing. */
const AT_LEAST = 4;

/**
 * "Because you watched X" rows for one person. The seeds are what they watched or
 * finished most recently (the library is newest first). What they already have is
 * left out of every row, and a title is shown once even when two seeds suggest it.
 * A seed TMDB cannot answer for is skipped; the rest still show.
 */
export async function forYou(userId: string): Promise<ForYouRow[]> {
  const library = await listEntries(userId);
  const have = new Set(library.map((e) => `${e.title.kind}:${e.title.externalId}`));
  const seeds = library.filter((e) => e.status === "watching" || e.status === "completed").slice(0, SEEDS);

  const answers = await Promise.all(seeds.map((e) => recommendations(e.title.kind, e.title.externalId).catch(() => null)));
  const shown = new Set<string>();
  const rows: ForYouRow[] = [];
  seeds.forEach((seed, i) => {
    const items = (answers[i] ?? []).filter((r) => {
      const key = `${r.kind}:${r.externalId}`;
      if (have.has(key) || shown.has(key)) return false;
      shown.add(key);
      return true;
    });
    if (items.length >= AT_LEAST) rows.push({ because: { kind: seed.title.kind, externalId: seed.title.externalId, name: seed.title.name, watching: seed.status === "watching" }, items });
  });
  return rows;
}
