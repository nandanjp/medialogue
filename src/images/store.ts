import { and, eq, inArray, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { images, reviews } from "../db/schema.ts";
import type { Block } from "../reviews/model.ts";
import { removeImage, saveImage } from "./files.ts";

/** Per person, counting both copies of every picture (ADR-0010). */
export const QUOTA_BYTES = 250 * 1024 * 1024;
/** How long an upload no review uses is kept, for the editor's save to catch up. */
const ORPHAN_HOURS = 24;

export class ImageRuleError extends Error {}

export type ImageInfo = { id: string; width: number; height: number };

/** Deletes this person's pictures that no review has used for a day: rows, then files. */
export async function sweepOrphans(userId: string): Promise<number> {
  const gone = await getDb()
    .delete(images)
    .where(and(eq(images.userId, userId), isNull(images.reviewId), lt(sql`coalesce(${images.unusedSince}, ${images.createdAt})`, sql`now() - make_interval(hours => ${ORPHAN_HOURS})`)))
    .returning({ id: images.id });
  // A crash between the two leaves files no row names; nothing else is affected.
  for (const { id } of gone) await removeImage(userId, id);
  return gone.length;
}

export async function addImage(userId: string, display: Uint8Array, thumb: Uint8Array, width: number, height: number): Promise<ImageInfo> {
  await sweepOrphans(userId);
  const bytes = display.byteLength + thumb.byteLength;
  const [used] = await getDb()
    .select({ total: sql<number>`coalesce(sum(${images.bytes}), 0)::int` })
    .from(images)
    .where(eq(images.userId, userId));
  if ((used?.total ?? 0) + bytes > QUOTA_BYTES) throw new ImageRuleError("You've used all 250 MB of space for pictures. Remove some from your reviews to add more.");

  // Files first: a row is what makes a picture exist, so a failure in between
  // leaves an unreferenced file rather than a row pointing at nothing.
  const id = crypto.randomUUID();
  await saveImage(userId, id, display, thumb);
  await getDb().insert(images).values({ id, userId, width, height, bytes });
  return { id, width, height };
}

/**
 * The image if `viewerId` may see it: its owner always; anyone, signed in or
 * not, when it belongs to a published review (ADR-0010).
 */
export async function viewable(imageId: string, viewerId: string | null) {
  const [row] = await getDb()
    .select({ id: images.id, userId: images.userId, visibility: reviews.visibility })
    .from(images)
    .leftJoin(reviews, eq(reviews.id, images.reviewId))
    .where(eq(images.id, imageId));
  if (row === undefined) return undefined;
  return row.userId === viewerId || row.visibility === "public" ? { id: row.id, userId: row.userId } : undefined;
}

/** Every uploaded picture a review's body names, inside spoilers too. */
export function imageIdsIn(blocks: Block[]): string[] {
  const ids: string[] = [];
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.type === "image" && b.imageId !== undefined) ids.push(b.imageId);
      if ("children" in b) walk(b.children);
    }
  };
  walk(blocks);
  return ids;
}

/** Refuses a body or header naming a picture that is not the writer's own. */
export async function assertOwned(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const unique = [...new Set(ids)];
  const owned = await getDb()
    .select({ id: images.id })
    .from(images)
    .where(and(eq(images.userId, userId), inArray(images.id, unique)));
  if (owned.length !== unique.length) throw new ImageRuleError("That review names a picture that isn't yours.");
}

/**
 * Deletes pictures a review no longer uses, rows then files, unless another of
 * the person's reviews still names one, which then takes it over. A deleted
 * picture is gone at once: there is no undo in the editor to bring it back for.
 */
export async function releaseImages(userId: string, reviewId: string, ids: string[]): Promise<void> {
  for (const id of ids) {
    const [elsewhere] = await getDb()
      .select({ id: reviews.id })
      .from(reviews)
      .where(and(eq(reviews.userId, userId), ne(reviews.id, reviewId), or(eq(reviews.headerImageId, id), sql`${reviews.body}::text like ${`%${id}%`}`)))
      .limit(1);
    if (elsewhere !== undefined) {
      await getDb().update(images).set({ reviewId: elsewhere.id, unusedSince: null }).where(eq(images.id, id));
      continue;
    }
    const gone = await getDb().delete(images).where(and(eq(images.id, id), eq(images.userId, userId))).returning({ id: images.id });
    // A crash between the two leaves a file no row names; nothing else is affected.
    if (gone.length > 0) await removeImage(userId, id);
  }
}

/**
 * Makes the review's images exactly the ones it now names, in its body or as
 * its header: those are attached, and any it stopped naming are deleted
 * (releaseImages). Uploads never used anywhere for a day are swept as well, so
 * an abandoned upload does not wait for its owner's next one.
 */
export async function syncAttachments(userId: string, reviewId: string): Promise<void> {
  const [review] = await getDb().select({ body: reviews.body, header: reviews.headerImageId }).from(reviews).where(eq(reviews.id, reviewId));
  if (review === undefined) return;
  const named = [...new Set([...imageIdsIn(review.body), ...(review.header === null ? [] : [review.header])])];

  if (named.length > 0) {
    await getDb()
      .update(images)
      .set({ reviewId, unusedSince: null })
      .where(and(eq(images.userId, userId), inArray(images.id, named), or(isNull(images.reviewId), eq(images.reviewId, reviewId))));
  }
  const dropped = await getDb()
    .select({ id: images.id })
    .from(images)
    .where(and(eq(images.userId, userId), eq(images.reviewId, reviewId), ...(named.length > 0 ? [notInArray(images.id, named)] : [])));
  await releaseImages(userId, reviewId, dropped.map((d) => d.id));
  await sweepOrphans(userId);
}
