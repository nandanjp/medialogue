import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { discoverRows } from "../db/schema.ts";
import type { SearchResult } from "../catalog/shared.ts";
import { cacheKey, ROWS } from "./rows.ts";
import type { DiscoverRow, RowKey } from "./shared.ts";

/** Lists move slowly; a few hours behind TMDB is fine, and spares it 1,000 people's visits. */
const FRESH_MS = 6 * 60 * 60 * 1000;
const refreshing = new Set<string>();


async function fetchAndStore(key: RowKey, cached: string): Promise<SearchResult[]> {
  const items = await ROWS[key].fetch();
  await getDb()
    .insert(discoverRows)
    .values({ key: cached, items, fetchedAt: sql`now()` })
    .onConflictDoUpdate({ target: discoverRows.key, set: { items, fetchedAt: sql`now()` } });
  // Yesterday's copies of the daily rows are never read again.
  await getDb().delete(discoverRows).where(lt(discoverRows.fetchedAt, sql`now() - interval '2 days'`));
  return items;
}

/**
 * A row from the cache, fetching it when missing and refreshing it behind the
 * response when stale. Null when it is missing and TMDB cannot be reached: the
 * page shows the rows it has rather than none.
 */
export async function getRow(key: RowKey): Promise<DiscoverRow | null> {
  const cached = cacheKey(key);
  const [row] = await getDb().select().from(discoverRows).where(eq(discoverRows.key, cached));
  const meta = { key, title: ROWS[key].title, subtitle: ROWS[key].subtitle };

  if (row !== undefined) {
    if (Date.now() - row.fetchedAt.getTime() > FRESH_MS && !refreshing.has(cached)) {
      refreshing.add(cached);
      fetchAndStore(key, cached)
        .catch((e: unknown) => console.error(`refresh of ${cached} failed: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => refreshing.delete(cached));
    }
    return { ...meta, items: row.items as SearchResult[] };
  }
  try {
    return { ...meta, items: await fetchAndStore(key, cached) };
  } catch (e: unknown) {
    console.error(`discover row ${key} unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
