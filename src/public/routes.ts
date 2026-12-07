import { Hono } from "hono";
import type { AppEnv } from "../http/security.ts";
import { parseReviewSlug } from "../people/shared.ts";
import { z } from "zod";
import { publicProfile, publicReview, recentReviews, reviewsOfTitle } from "./store.ts";
import { BROWSE_KINDS } from "../discover/shared.ts";

const notFound = { error: "not found" };

/** Readable signed out (named public in security.ts). Only published reviews reach here. */
/** "<publication time>_<review id>", as the previous page's `next` gave it. */
const cursor = z
  .string()
  .regex(/^(.+)_([0-9a-f-]{36})$/)
  .transform((s) => {
    const at = s.slice(0, s.lastIndexOf("_"));
    return { at: new Date(at), id: s.slice(s.lastIndexOf("_") + 1), valid: z.iso.datetime().safeParse(at).success };
  })
  .refine((c) => c.valid)
  .optional();
const titleParams = z.object({ kind: z.enum(["tv", "movie"]), id: z.coerce.number().int().positive() });

export const publicRoutes = new Hono<AppEnv>()
  .get("/reviews", async (c) => {
    const after = cursor.safeParse(c.req.query("after"));
    if (!after.success) return c.json({ error: "after: the `next` the previous page gave" }, 400);
    // ?kind= for a Discover kind's own reviews (K-dramas, anime…).
    const kind = z.enum(BROWSE_KINDS).optional().safeParse(c.req.query("kind"));
    if (!kind.success) return c.json({ error: `kind: one of ${BROWSE_KINDS.join(", ")}` }, 400);
    return c.json(await recentReviews(after.data === undefined ? null : { at: after.data.at, id: after.data.id }, kind.data ?? null));
  })
  .get("/titles/:kind/:id/reviews", async (c) => {
    const params = titleParams.safeParse(c.req.param());
    if (!params.success) return c.json(notFound, 404);
    return c.json(await reviewsOfTitle(params.data.kind, params.data.id));
  })
  .get("/people/:handle", async (c) => {
    const profile = await publicProfile(c.req.param("handle"));
    return profile === null ? c.json(notFound, 404) : c.json(profile);
  })
  .get("/people/:handle/reviews/:slug", async (c) => {
    const target = parseReviewSlug(c.req.param("slug"));
    if (target === null) return c.json(notFound, 404);
    const review = await publicReview(c.req.param("handle"), target.kind, target.externalId, target.season);
    return review === null ? c.json(notFound, 404) : c.json(review);
  });
