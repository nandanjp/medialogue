import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { TmdbNotFound, TmdbUnavailable } from "../catalog/tmdb.ts";
import type { AppEnv } from "../http/security.ts";
import { putBody } from "./schema.ts";
import { MAX_RATING, MAX_VERDICT } from "./shared.ts";
import { deleteReview, getReview, ImageRuleError, listReviews, ReviewRuleError, reviewsOfTitle, saveBody, saveDetails } from "./store.ts";

/** A very long review is tens of kilobytes; pictures are links, not inline. */
const MAX_BODY_BYTES = 1_048_576;

const titleParams = z.object({ kind: z.enum(["tv", "movie"]), id: z.coerce.number().int().positive() });
/** `?season=2` for one season; absent for the whole title. */
const scope = z.object({ season: z.coerce.number().int().min(1).max(1_000).optional() });
const details = z
  .strictObject({
    rating: z.number().min(0.5).max(MAX_RATING).multipleOf(0.5).nullable().optional(),
    verdict: z.string().trim().max(MAX_VERDICT).optional(),
    header: z
      .union([
        z.strictObject({ imageId: z.uuid() }),
        // A path on TMDB's image server, as its API gives them: "/abc123.jpg".
        z.strictObject({ backdropPath: z.string().regex(/^\/[\w-]+\.(jpg|png)$/) }),
      ])
      .nullable()
      .optional(),
    visibility: z.enum(["private", "public"]).optional(),
  })
  .refine((d) => d.rating !== undefined || d.verdict !== undefined || d.header !== undefined || d.visibility !== undefined, "nothing to change");

type Target = { kind: "tv" | "movie"; id: number; season: number | null };

function target(c: Context): Target | null {
  const params = titleParams.safeParse(c.req.param());
  const query = scope.safeParse(c.req.query());
  if (!params.success || !query.success) return null;
  return { kind: params.data.kind, id: params.data.id, season: query.data.season ?? null };
}

function failure(c: Context, e: unknown) {
  if (e instanceof ReviewRuleError || e instanceof ImageRuleError) return c.json({ error: e.message }, 422);
  if (e instanceof TmdbNotFound) return c.json({ error: "not found" }, 404);
  if (e instanceof TmdbUnavailable) {
    console.error(e.message);
    return c.json({ error: "The catalogue is unavailable right now. Try again shortly." }, 502);
  }
  throw e;
}

export const reviewRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await listReviews(c.get("user").id)))

  .get("/:kind/:id", async (c) => {
    const t = target(c);
    if (t === null) return c.json({ error: "not found" }, 404);
    return c.json(await reviewsOfTitle(c.get("user").id, t.kind, t.id));
  })

  .get("/:kind/:id/review", async (c) => {
    const t = target(c);
    if (t === null) return c.json({ error: "not found" }, 404);
    return c.json({ review: await getReview(c.get("user").id, t.kind, t.id, t.season) });
  })

  .put(
    "/:kind/:id/review/body",
    bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: "That review is too long to save." }, 413) }),
    async (c) => {
      const t = target(c);
      if (t === null) return c.json({ error: "not found" }, 404);
      const body = putBody.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json({ error: body.error.issues[0]?.message ?? "that is not a review body" }, 400);
      try {
        const result = await saveBody(c.get("user").id, t.kind, t.id, t.season, body.data.blocks, body.data.revision);
        return "conflict" in result ? c.json(result.conflict, 409) : c.json(result.saved);
      } catch (e: unknown) {
        return failure(c, e);
      }
    },
  )

  .patch("/:kind/:id/review", async (c) => {
    const t = target(c);
    if (t === null) return c.json({ error: "not found" }, 404);
    const body = details.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: `a rating from 0.5 to ${MAX_RATING} in halves, a verdict of up to ${MAX_VERDICT} characters, or a header picture` }, 400);
    try {
      return c.json(await saveDetails(c.get("user").id, t.kind, t.id, t.season, body.data));
    } catch (e: unknown) {
      return failure(c, e);
    }
  })

  .delete("/:kind/:id/review", async (c) => {
    const t = target(c);
    if (t === null) return c.json({ error: "not found" }, 404);
    return (await deleteReview(c.get("user").id, t.kind, t.id, t.season)) ? c.body(null, 204) : c.json({ error: "no such review" }, 404);
  });
