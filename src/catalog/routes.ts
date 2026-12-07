import { Hono, type Context } from "hono";
import { z } from "zod";
import { withinLimit } from "../http/rate-limit.ts";
import type { AppEnv } from "../http/security.ts";
import { getTitle } from "./store.ts";
import { backdrops, extras, person, search, season, TmdbNotFound, TmdbUnavailable } from "./tmdb.ts";
import { memo } from "./memo.ts";
import type { PersonDetail, SeasonDetail, TitleExtras } from "./shared.ts";

const HOUR_MS = 60 * 60 * 1000;
const extrasKept = memo<TitleExtras>(12 * HOUR_MS);
const seasonsKept = memo<SeasonDetail>(6 * HOUR_MS);
const peopleKept = memo<PersonDetail>(24 * HOUR_MS);
/** Forgets what TMDB answered (tests). */
export const forgetCatalogExtras = (): void => {
  extrasKept.clear();
  seasonsKept.clear();
  peopleKept.clear();
};

/** TMDB's answer, or the catalogue's not-found or unavailable. */
async function fromTmdb<T>(c: Context<AppEnv>, load: () => Promise<T>) {
  try {
    return c.json(await load());
  } catch (e: unknown) {
    if (e instanceof TmdbNotFound) return c.json({ error: "not found" }, 404);
    if (e instanceof TmdbUnavailable) {
      console.error(e.message);
      return c.json(unavailable, 502);
    }
    throw e;
  }
}
const personParams = z.object({ id: z.coerce.number().int().positive() });
const seasonParams = z.object({ id: z.coerce.number().int().positive(), n: z.coerce.number().int().min(0).max(500) });

/**
 * Per user per minute. TMDB limits by address, and every user shares the
 * cluster's one, so one person hammering search must not starve the rest.
 */
const SEARCHES_PER_MINUTE = 60;

const searchQuery = z.object({
  q: z.string().trim().min(1).max(200),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
const titleParams = z.object({ kind: z.enum(["tv", "movie"]), id: z.coerce.number().int().positive() });

const unavailable = { error: "The catalogue is unavailable right now. Try again shortly." };

export const catalogRoutes = new Hono<AppEnv>()
  .get("/search", async (c) => {
    const parsed = searchQuery.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: "a search needs a query of up to 200 characters" }, 400);
    if (!(await withinLimit(`search:${c.get("user").id}`, SEARCHES_PER_MINUTE, 60))) {
      return c.json({ error: "Too many searches. Wait a moment and try again." }, 429);
    }
    try {
      return c.json(await search(parsed.data.q, parsed.data.page));
    } catch (e: unknown) {
      if (e instanceof TmdbUnavailable) {
        console.error(e.message);
        return c.json(unavailable, 502);
      }
      throw e;
    }
  })

  // Before /:kind/:id, which would take "person" for a kind.
  .get("/person/:id", async (c) => {
    const parsed = personParams.safeParse(c.req.param());
    if (!parsed.success) return c.json({ error: "not found" }, 404);
    return fromTmdb(c, () => peopleKept(String(parsed.data.id), () => person(parsed.data.id)));
  })

  .get("/tv/:id/season/:n", async (c) => {
    const parsed = seasonParams.safeParse(c.req.param());
    if (!parsed.success) return c.json({ error: "not found" }, 404);
    const { id, n } = parsed.data;
    return fromTmdb(c, () => seasonsKept(`${id}:${n}`, () => season(id, n)));
  })

  .get("/:kind/:id/extras", async (c) => {
    const parsed = titleParams.safeParse(c.req.param());
    if (!parsed.success) return c.json({ error: "not found" }, 404);
    const { kind, id } = parsed.data;
    return fromTmdb(c, () => extrasKept(`${kind}:${id}`, () => extras(kind, id)));
  })

  .get("/:kind/:id/backdrops", async (c) => {
    const parsed = titleParams.safeParse(c.req.param());
    if (!parsed.success) return c.json({ error: "not found" }, 404);
    try {
      return c.json(await backdrops(parsed.data.kind, parsed.data.id));
    } catch (e: unknown) {
      if (e instanceof TmdbNotFound) return c.json({ error: "not found" }, 404);
      if (e instanceof TmdbUnavailable) {
        console.error(e.message);
        return c.json(unavailable, 502);
      }
      throw e;
    }
  })

  .get("/:kind/:id", async (c) => {
    const parsed = titleParams.safeParse(c.req.param());
    if (!parsed.success) return c.json({ error: "not found" }, 404);
    try {
      return c.json(await getTitle(parsed.data.kind, parsed.data.id));
    } catch (e: unknown) {
      if (e instanceof TmdbNotFound) return c.json({ error: "not found" }, 404);
      if (e instanceof TmdbUnavailable) {
        console.error(e.message);
        return c.json(unavailable, 502);
      }
      throw e;
    }
  });
