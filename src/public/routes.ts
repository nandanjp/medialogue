import { Hono } from "hono";
import type { AppEnv } from "../http/security.ts";
import { parseReviewSlug } from "../people/shared.ts";
import { publicProfile, publicReview } from "./store.ts";

const notFound = { error: "not found" };

/** Readable signed out (named public in security.ts). Only published reviews reach here. */
export const publicRoutes = new Hono<AppEnv>()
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
