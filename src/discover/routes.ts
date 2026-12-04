import { Hono } from "hono";
import type { AppEnv } from "../http/security.ts";
import { ROW_KEYS } from "./rows.ts";
import type { RowKey } from "./shared.ts";
import { getRow } from "./store.ts";

/** `?rows=a,b` for some (Home asks for two); every row when absent. */
export const discoverRoutes = new Hono<AppEnv>().get("/", async (c) => {
  const asked = c.req.query("rows");
  const keys = asked === undefined ? ROW_KEYS : asked.split(",");
  if (keys.some((k) => !(ROW_KEYS as string[]).includes(k))) return c.json({ error: `rows: any of ${ROW_KEYS.join(", ")}` }, 400);
  const rows = await Promise.all((keys as RowKey[]).map(getRow));
  return c.json(rows.filter((r) => r !== null && r.items.length > 0));
});
