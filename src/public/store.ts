import { and, arrayContains, desc, eq, isNotNull, isNull, lt, not, or, type SQL } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { reviews, seasons, titles, users } from "../db/schema.ts";
import type { CatalogKind } from "../catalog/shared.ts";
import type { BrowseKind } from "../discover/shared.ts";
import { excerptOf } from "../reviews/store.ts";
import type { CommunityPage, CommunityReview, PublicProfile, PublicReview, PublicReviewSummary } from "./shared.ts";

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

/** Every published review with its author, the shape both lists below share. */
const communityRows = () =>
  getDb()
    .select({ r: reviews, t: titles, seasonName: seasons.name, handle: users.handle, name: users.publicName })
    .from(reviews)
    .innerJoin(titles, eq(titles.id, reviews.titleId))
    .innerJoin(users, eq(users.id, reviews.userId))
    .leftJoin(seasons, and(eq(seasons.titleId, reviews.titleId), eq(seasons.number, reviews.season)));

type CommunityRow = Row & { handle: string | null; name: string | null };

const isPublished = and(eq(reviews.visibility, "public"), isNotNull(reviews.publishedAt), isNotNull(users.handle), isNotNull(users.publicName));

const toCommunity = (row: CommunityRow): CommunityReview => ({ ...toSummary(row), author: { handle: row.handle!, name: row.name! } });

export const FEED_PAGE = 20;

export type Cursor = { at: Date; id: string };

const japaneseAnimation = and(eq(titles.animation, true), eq(titles.originalLanguage, "ja"))!;
const drama = (country: string) => and(eq(titles.kind, "tv"), arrayContains(titles.originCountries, [country]), eq(titles.animation, false))!;
/** Which titles a Discover kind covers, as labelFor names them: a K-drama is Korean, live-action TV; anime is Japanese animation. */
const OF_KIND: Record<BrowseKind, SQL> = {
  kdrama: drama("KR"),
  cdrama: drama("CN"),
  jdrama: drama("JP"),
  thai: drama("TH"),
  anime: and(eq(titles.kind, "tv"), japaneseAnimation)!,
  "anime-film": and(eq(titles.kind, "movie"), japaneseAnimation)!,
  series: eq(titles.kind, "tv"),
  film: and(eq(titles.kind, "movie"), not(japaneseAnimation))!,
};

/**
 * The newest published reviews across everyone. Paged from where the last page
 * ended rather than by offset, so reviews published while someone reads do not
 * shift the next page under them. The review id breaks ties, so two published
 * in the same instant are never split across a page and skipped.
 */
export async function recentReviews(after: Cursor | null, kind: BrowseKind | null = null): Promise<CommunityPage> {
  const rows = await communityRows()
    .where(
      and(
        isPublished,
        kind === null ? undefined : OF_KIND[kind],
        after === null ? undefined : or(lt(reviews.publishedAt, after.at), and(eq(reviews.publishedAt, after.at), lt(reviews.id, after.id))),
      ),
    )
    .orderBy(desc(reviews.publishedAt), desc(reviews.id))
    .limit(FEED_PAGE + 1);
  const page = rows.slice(0, FEED_PAGE);
  const last = page.at(-1);
  return {
    reviews: page.map(toCommunity),
    next: rows.length > FEED_PAGE && last !== undefined ? `${last.r.publishedAt!.toISOString()}_${last.r.id}` : null,
  };
}

/** The published reviews of one title, its seasons' included, newest first. */
export async function reviewsOfTitle(kind: CatalogKind, externalId: number): Promise<CommunityReview[]> {
  const rows = await communityRows()
    .where(and(isPublished, eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)))
    .orderBy(desc(reviews.publishedAt))
    .limit(100);
  return rows.map(toCommunity);
}
