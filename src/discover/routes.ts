import { Hono } from "hono";
import { z } from "zod";
import { TmdbUnavailable } from "../catalog/tmdb.ts";
import { withinLimit } from "../http/rate-limit.ts";
import { browse, genres } from "./browse.ts";
import { BROWSE_KINDS, BROWSE_SORTS, THEME_KEYS, type ThemeKey } from "./shared.ts";
import type { AppEnv } from "../http/security.ts";
import { ROW_KEYS } from "./rows.ts";
import type { RowKey } from "./shared.ts";
import { getRow } from "./store.ts";
import { forYou } from "./for-you.ts";

/** `?rows=a,b` for some (Home asks for two); every row when absent. */
const thisYear = new Date().getFullYear();
const year = z.coerce.number().int().min(1900).max(thisYear + 2);
const browseQuery = z
  .object({
    kind: z.enum(BROWSE_KINDS),
    genres: z
      .string()
      .regex(/^\d{1,6}(,\d{1,6}){0,9}$/)
      .transform((s) => s.split(",").map(Number))
      .optional(),
    themes: z
      .string()
      .transform((s) => s.split(","))
      .pipe(z.array(z.enum(THEME_KEYS as [ThemeKey, ...ThemeKey[]])).max(3))
      .optional(),
    from: year.optional(),
    to: year.optional(),
    airing: z.enum(["1"]).optional(),
    rating: z.coerce.number().min(1).max(9.5).multipleOf(0.5).optional(),
    sort: z.enum(BROWSE_SORTS).default("popular"),
    page: z.coerce.number().int().min(1).max(500).default(1),
  })
  .refine((q) => q.from === undefined || q.to === undefined || q.from <= q.to, "from must not be after to");

/** Per person per minute, as search: TMDB limits by the cluster's one address (ADR-0006). */
const BROWSES_PER_MINUTE = 60;
const unavailable = { error: "The catalogue is unavailable right now. Try again shortly." };

export const discoverRoutes = new Hono<AppEnv>()
  .get("/browse", async (c) => {
    const q = browseQuery.safeParse(c.req.query());
    if (!q.success) return c.json({ error: q.error.issues[0]?.message ?? "invalid filters" }, 400);
    if (!(await withinLimit(`browse:${c.get("user").id}`, BROWSES_PER_MINUTE, 60))) return c.json({ error: "Too many requests. Wait a moment and try again." }, 429);
    const { page, genres: chosen, themes, from, to, airing, rating, ...rest } = q.data;
    try {
      return c.json(await browse({ ...rest, genres: chosen ?? [], themes: themes ?? [], from: from ?? null, to: to ?? null, airing: airing === "1", rating: rating ?? null }, page));
    } catch (e: unknown) {
      if (e instanceof TmdbUnavailable) {
        console.error(e.message);
        return c.json(unavailable, 502);
      }
      throw e;
    }
  })

  /** "Because you watched" rows from the person's own library; none for a library with nothing watched yet. */
  .get("/for-you", async (c) => {
    if (!(await withinLimit(`browse:${c.get("user").id}`, BROWSES_PER_MINUTE, 60))) return c.json({ error: "Too many requests. Wait a moment and try again." }, 429);
    return c.json(await forYou(c.get("user").id));
  })

  .get("/genres", async (c) => {
    const type = c.req.query("type");
    if (type !== "tv" && type !== "movie") return c.json({ error: "type: tv or movie" }, 400);
    try {
      return c.json(await genres(type));
    } catch (e: unknown) {
      if (e instanceof TmdbUnavailable) return c.json(unavailable, 502);
      throw e;
    }
  })

  .get("/", async (c) => {
  const asked = c.req.query("rows");
  const keys = asked === undefined ? ROW_KEYS : asked.split(",");
  if (keys.some((k) => !(ROW_KEYS as string[]).includes(k))) return c.json({ error: `rows: any of ${ROW_KEYS.join(", ")}` }, 400);
  const rows = await Promise.all((keys as RowKey[]).map(getRow));
  return c.json(rows.filter((r) => r !== null && r.items.length > 0));
});
