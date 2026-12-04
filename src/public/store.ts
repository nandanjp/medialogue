import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { reviews, seasons, titles, users } from "../db/schema.ts";
import type { CatalogKind } from "../catalog/shared.ts";
import { excerptOf } from "../reviews/store.ts";
import type { PublicProfile, PublicReview, PublicReviewSummary } from "./shared.ts";

/**
 * The public side of the app reads through here only, and every query in it
 * requires `visibility = 'public'` and an author with a handle and a name. A
 * private review is indistinguishable from one that does not exist.
 */
async function author(handle: string) {
  const [row] = await getDb()
    .select({ id: users.id, handle: users.handle, name: users.publicName })
    .from(users)
    .where(eq(users.handle, handle.toLowerCase()));
  return row === undefined || row.handle === null || row.name === null ? null : { id: row.id, handle: row.handle, name: row.name };
}

type Row = { r: typeof reviews.$inferSelect; t: typeof titles.$inferSelect; seasonName: string | null };

function toSummary({ r, t, seasonName }: Row): PublicReviewSummary {
  return {
    title: {
      kind: t.kind,
      externalId: t.externalId,
      name: t.name,
      posterPath: t.posterPath,
      releasedOn: t.releasedOn,
      airing: t.airing,
      originCountries: t.originCountries,
      originalLanguage: t.originalLanguage,
      animation: t.animation,
    },
    season: r.season,
    seasonName,
    rating: r.rating === null ? null : r.rating / 2,
    verdict: r.verdict,
    excerpt: excerptOf(r.body),
    header: r.headerImageId !== null ? { imageId: r.headerImageId } : r.headerBackdrop !== null ? { backdropPath: r.headerBackdrop } : null,
    publishedAt: (r.publishedAt ?? r.updatedAt).toISOString(),
  };
}

const publicRows = () =>
  getDb()
    .select({ r: reviews, t: titles, seasonName: seasons.name })
    .from(reviews)
    .innerJoin(titles, eq(titles.id, reviews.titleId))
    .leftJoin(seasons, and(eq(seasons.titleId, reviews.titleId), eq(seasons.number, reviews.season)));

export async function publicProfile(handle: string): Promise<PublicProfile | null> {
  const who = await author(handle);
  if (who === null) return null;
  const rows = await publicRows()
    .where(and(eq(reviews.userId, who.id), eq(reviews.visibility, "public")))
    .orderBy(desc(reviews.publishedAt));
  return { author: { handle: who.handle, name: who.name }, reviews: rows.map(toSummary) };
}

export async function publicReview(handle: string, kind: CatalogKind, externalId: number, season: number | null): Promise<PublicReview | null> {
  const who = await author(handle);
  if (who === null) return null;
  const [row] = await publicRows().where(
    and(
      eq(reviews.userId, who.id),
      eq(reviews.visibility, "public"),
      eq(titles.source, "tmdb"),
      eq(titles.kind, kind),
      eq(titles.externalId, externalId),
      season === null ? isNull(reviews.season) : eq(reviews.season, season),
    ),
  );
  if (row === undefined) return null;
  return { ...toSummary(row), author: { handle: who.handle, name: who.name }, blocks: row.r.body, updatedAt: row.r.updatedAt.toISOString() };
}
