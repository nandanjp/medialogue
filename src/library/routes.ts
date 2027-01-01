import { Hono, type Context } from "hono";
import { z } from "zod";
import { TmdbNotFound, TmdbUnavailable } from "../catalog/tmdb.ts";
import type { AppEnv } from "../http/security.ts";
import { STATUSES } from "./shared.ts";
import { findEntry, LibraryRuleError, listEntries, removeEntry, setEntry, watchedNext } from "./store.ts";

const titleParams = z.object({ kind: z.enum(["tv", "movie"]), id: z.coerce.number().int().positive() });
const listQuery = z.object({ status: z.enum(STATUSES).optional() });
const progress = z.object({ season: z.number().int().min(1), episode: z.number().int().min(1) });
const setBody = z.object({ status: z.enum(STATUSES), progress: progress.nullable().optional(), finishedAt: z.iso.datetime({ offset: true }).optional() });

/** The failures a library change can meet, as answers. Anything else is a bug and propagates. */
function failure(c: Context, e: unknown) {
  if (e instanceof LibraryRuleError) return c.json({ error: e.message }, 422);
  if (e instanceof TmdbNotFound) return c.json({ error: "not found" }, 404);
  if (e instanceof TmdbUnavailable) {
    console.error(e.message);
    return c.json({ error: "The catalogue is unavailable right now. Try again shortly." }, 502);
  }
  throw e;
}

export const libraryRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const query = listQuery.safeParse(c.req.query());
    if (!query.success) return c.json({ error: "unknown status" }, 400);
    return c.json(await listEntries(c.get("user").id, query.data.status));
  })

  .get("/:kind/:id", async (c) => {
    const params = titleParams.safeParse(c.req.param());
    if (!params.success) return c.json({ error: "not found" }, 404);
    return c.json({ entry: await findEntry(c.get("user").id, params.data.kind, params.data.id) });
  })

  .put("/:kind/:id", async (c) => {
    const params = titleParams.safeParse(c.req.param());
    if (!params.success) return c.json({ error: "not found" }, 404);
    const body = setBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "a status, and optionally a season and episode or a finish time, are required" }, 400);
    try {
      const { status, progress, finishedAt } = body.data;
      return c.json(await setEntry(c.get("user").id, params.data.kind, params.data.id, status, progress, finishedAt === undefined ? undefined : new Date(finishedAt)));
    } catch (e: unknown) {
      return failure(c, e);
    }
  })

  .post("/:kind/:id/next", async (c) => {
    const params = titleParams.safeParse(c.req.param());
    if (!params.success) return c.json({ error: "not found" }, 404);
    try {
      return c.json(await watchedNext(c.get("user").id, params.data.kind, params.data.id));
    } catch (e: unknown) {
      return failure(c, e);
    }
  })

  .delete("/:kind/:id", async (c) => {
    const params = titleParams.safeParse(c.req.param());
    if (!params.success) return c.json({ error: "not found" }, 404);
    return (await removeEntry(c.get("user").id, params.data.kind, params.data.id)) ? c.body(null, 204) : c.json({ error: "not in your library" }, 404);
  });
