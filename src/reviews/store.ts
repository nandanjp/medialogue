import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { images, reviews, titles, users } from "../db/schema.ts";
import { assertOwned, imageIdsIn, releaseImages, syncAttachments } from "../images/store.ts";
import type { CatalogKind, TitleDetail } from "../catalog/shared.ts";
import { resolveTitle } from "../catalog/store.ts";
import type { Block } from "./model.ts";
import type { Header, Review, ReviewSummary, Visibility } from "./shared.ts";

/** A request the rules refuse; the message is shown to the person. */
export class ReviewRuleError extends Error {}
export { ImageRuleError } from "../images/store.ts";

const EXCERPT_LENGTH = 180;

/** The opening words of a review. What a spoiler hides is never part of it. */
export function excerptOf(blocks: Block[]): string {
  const words: string[] = [];
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (words.join(" ").length >= EXCERPT_LENGTH) return;
      if ("text" in b && b.type !== "spoiler") words.push(b.text.map((s) => s.text).join(""));
      if ("children" in b && b.type !== "spoiler") walk(b.children);
    }
  };
  walk(blocks);
  const all = words.join(" ").replace(/\s+/g, " ").trim();
  return all.length <= EXCERPT_LENGTH ? all : `${all.slice(0, EXCERPT_LENGTH).replace(/\s+\S*$/, "")}…`;
}

/** A season must be one the show has, and a film has none. */
function checkSeason(title: TitleDetail, season: number | null): void {
  if (season === null) return;
  if (title.kind === "movie") throw new ReviewRuleError("A film has no seasons to review.");
  if (!title.seasons.some((s) => s.number === season && s.number > 0)) throw new ReviewRuleError("That season isn't in this show.");
}

type Row = typeof reviews.$inferSelect;
type TitleRow = typeof titles.$inferSelect;

function toSummary(r: Row, t: TitleRow): ReviewSummary {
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
    rating: r.rating === null ? null : r.rating / 2,
    verdict: r.verdict,
    excerpt: excerptOf(r.body),
    header: r.headerImageId !== null ? { imageId: r.headerImageId } : r.headerBackdrop !== null ? { backdropPath: r.headerBackdrop } : null,
    visibility: r.visibility,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const toReview = (r: Row, t: TitleRow): Review => ({ ...toSummary(r, t), blocks: r.body, revision: r.revision });

const seasonIs = (season: number | null) => (season === null ? isNull(reviews.season) : eq(reviews.season, season));

export async function listReviews(userId: string): Promise<ReviewSummary[]> {
  const rows = await getDb()
    .select({ r: reviews, t: titles })
    .from(reviews)
    .innerJoin(titles, eq(titles.id, reviews.titleId))
    .where(eq(reviews.userId, userId))
    .orderBy(desc(reviews.updatedAt));
  return rows.map(({ r, t }) => toSummary(r, t));
}

/** Every review this person wrote of one title: the whole, then seasons in order. */
export async function reviewsOfTitle(userId: string, kind: CatalogKind, externalId: number): Promise<ReviewSummary[]> {
  const rows = await getDb()
    .select({ r: reviews, t: titles })
    .from(reviews)
    .innerJoin(titles, eq(titles.id, reviews.titleId))
    .where(and(eq(reviews.userId, userId), eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)))
    .orderBy(sql`${reviews.season} asc nulls first`);
  return rows.map(({ r, t }) => toSummary(r, t));
}

async function find(userId: string, titleId: string, season: number | null) {
  const [row] = await getDb()
    .select({ r: reviews, t: titles })
    .from(reviews)
    .innerJoin(titles, eq(titles.id, reviews.titleId))
    .where(and(eq(reviews.userId, userId), eq(reviews.titleId, titleId), seasonIs(season)));
  return row;
}

/** Without fetching from TMDB: a title nobody has opened has no reviews. */
export async function getReview(userId: string, kind: CatalogKind, externalId: number, season: number | null): Promise<Review | null> {
  const [title] = await getDb()
    .select({ id: titles.id })
    .from(titles)
    .where(and(eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)));
  if (title === undefined) return null;
  const row = await find(userId, title.id, season);
  return row === undefined ? null : toReview(row.r, row.t);
}

/** The review's row, made empty if this is the first thing saved to it. */
async function ensure(userId: string, kind: CatalogKind, externalId: number, season: number | null): Promise<string> {
  const { id: titleId, detail } = await resolveTitle(kind, externalId);
  checkSeason(detail, season);
  await getDb().insert(reviews).values({ userId, titleId, season }).onConflictDoNothing();
  return titleId;
}

export type BodySave = { saved: Review } | { conflict: Review };

/**
 * Saves the body whole, only from the revision it was edited on. A save made
 * on an older revision changes nothing and returns what is stored now, so the
 * editor can say so instead of erasing the newer version.
 */
export async function saveBody(userId: string, kind: CatalogKind, externalId: number, season: number | null, blocks: Block[], revision: number): Promise<BodySave> {
  await assertOwned(userId, imageIdsIn(blocks));
  const titleId = await ensure(userId, kind, externalId, season);
  const [updated] = await getDb()
    .update(reviews)
    .set({ body: blocks, revision: sql`${reviews.revision} + 1`, updatedAt: sql`now()` })
    .where(and(eq(reviews.userId, userId), eq(reviews.titleId, titleId), seasonIs(season), eq(reviews.revision, revision)))
    .returning({ id: reviews.id });
  const row = (await find(userId, titleId, season))!;
  if (updated !== undefined) await syncAttachments(userId, row.r.id);
  return updated === undefined ? { conflict: toReview(row.r, row.t) } : { saved: toReview(row.r, row.t) };
}

/** Rating and verdict: small fields, saved as they change, last write wins. */
export async function saveDetails(userId: string, kind: CatalogKind, externalId: number, season: number | null, details: { rating?: number | null; verdict?: string; header?: Header; visibility?: Visibility }): Promise<Review> {
  const header = details.header;
  if (details.visibility === "public") {
    const [me] = await getDb().select({ handle: users.handle, publicName: users.publicName }).from(users).where(eq(users.id, userId));
    if (me?.handle == null || me.publicName == null) throw new ReviewRuleError("Choose a handle and the name to sign with in Settings before publishing.");
  }
  if (header != null && "imageId" in header) await assertOwned(userId, [header.imageId]);
  const titleId = await ensure(userId, kind, externalId, season);
  await getDb()
    .update(reviews)
    .set({
      ...(details.rating === undefined ? {} : { rating: details.rating === null ? null : Math.round(details.rating * 2) }),
      ...(details.verdict === undefined ? {} : { verdict: details.verdict }),
      ...(header === undefined
        ? {}
        : { headerImageId: header !== null && "imageId" in header ? header.imageId : null, headerBackdrop: header !== null && "backdropPath" in header ? header.backdropPath : null }),
      ...(details.visibility === undefined ? {} : { visibility: details.visibility, ...(details.visibility === "public" ? { publishedAt: sql`now()` } : {}) }),
      updatedAt: sql`now()`,
    })
    .where(and(eq(reviews.userId, userId), eq(reviews.titleId, titleId), seasonIs(season)));
  const row = (await find(userId, titleId, season))!;
  if (header !== undefined) await syncAttachments(userId, row.r.id);
  return toReview(row.r, row.t);
}

export async function deleteReview(userId: string, kind: CatalogKind, externalId: number, season: number | null): Promise<boolean> {
  const [title] = await getDb()
    .select({ id: titles.id })
    .from(titles)
    .where(and(eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)));
  if (title === undefined) return false;
  const review = await find(userId, title.id, season);
  if (review === undefined) return false;
  // Its pictures go with it, unless another review uses one (ADR-0010).
  const owned = await getDb().select({ id: images.id }).from(images).where(eq(images.reviewId, review.r.id));
  await releaseImages(userId, review.r.id, owned.map((i) => i.id));
  const gone = await getDb()
    .delete(reviews)
    .where(and(eq(reviews.userId, userId), eq(reviews.titleId, title.id), seasonIs(season)))
    .returning({ id: reviews.id });
  return gone.length > 0;
}
