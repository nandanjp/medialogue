import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { seasons, titles } from "../db/schema.ts";
import type { CatalogKind, TitleDetail } from "./shared.ts";
import * as tmdb from "./tmdb.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A show still airing gains episodes; anything else changes rarely (ADR-0006). */
const freshFor = (airing: boolean): number => (airing ? 1 : 7) * DAY_MS;

/** Refreshes already running in this process, so a popular stale title is fetched once. */
const refreshing = new Set<string>();

type TitleRow = typeof titles.$inferSelect;

async function read(kind: CatalogKind, externalId: number): Promise<{ row: TitleRow; detail: TitleDetail } | null> {
  const [row] = await getDb()
    .select()
    .from(titles)
    .where(and(eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)))
    .limit(1);
  if (row === undefined) return null;

  const rows = await getDb().select().from(seasons).where(eq(seasons.titleId, row.id)).orderBy(asc(seasons.number));
  const { id: _id, source: _source, fetchedAt: _fetchedAt, ...fields } = row;
  return {
    row,
    detail: {
      ...fields,
      seasons: rows
        .map(({ number, name, episodeCount, airDate, posterPath }) => ({ number, name, episodeCount, airDate, posterPath }))
        .sort((a, b) => (a.number === 0 ? 1 : b.number === 0 ? -1 : a.number - b.number)),
    },
  };
}

/** Writes a title and replaces its seasons, in one transaction so a reader never sees half. */
async function write(detail: TitleDetail): Promise<string> {
  const { seasons: list, ...fields } = detail;
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .insert(titles)
      .values({ ...fields, source: "tmdb", fetchedAt: sql`now()` })
      .onConflictDoUpdate({
        target: [titles.source, titles.kind, titles.externalId],
        set: { ...fields, fetchedAt: sql`now()` },
      })
      .returning({ id: titles.id });
    await tx.delete(seasons).where(eq(seasons.titleId, row!.id));
    if (list.length > 0) await tx.insert(seasons).values(list.map((s) => ({ ...s, titleId: row!.id })));
    return row!.id;
  });
}

function refreshInBackground(kind: CatalogKind, externalId: number): void {
  const key = `${kind}:${externalId}`;
  if (refreshing.has(key)) return;
  refreshing.add(key);
  // A failed refresh keeps the old row; the next stale read tries again.
  tmdb
    .details(kind, externalId)
    .then((detail) => write(detail))
    .catch((e: unknown) => console.error(`refresh of ${key} failed: ${e instanceof Error ? e.message : String(e)}`))
    .finally(() => refreshing.delete(key));
}

/**
 * The title from the cache, fetching it on a miss. A stale title is answered
 * from the cache at once and refreshed behind the response, so TMDB being slow
 * or down costs nothing for anything already seen.
 */
export async function getTitle(kind: CatalogKind, externalId: number): Promise<TitleDetail> {
  return (await resolveTitle(kind, externalId)).detail;
}

/** As getTitle, with our own id for the row: what library entries and reviews reference. */
export async function resolveTitle(kind: CatalogKind, externalId: number): Promise<{ id: string; detail: TitleDetail }> {
  const cached = await read(kind, externalId);
  if (cached !== null) {
    if (Date.now() - cached.row.fetchedAt.getTime() > freshFor(cached.row.airing)) refreshInBackground(kind, externalId);
    return { id: cached.row.id, detail: cached.detail };
  }
  const detail = await tmdb.details(kind, externalId);
  return { id: await write(detail), detail };
}
