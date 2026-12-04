import { sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";

/**
 * Counts a hit against `bucket` and says whether it is within `limit` for the
 * current window. One statement, so concurrent replicas cannot both read a
 * stale count.
 */
export async function withinLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await getDb().execute<{ hits: number }>(sql`
    insert into rate_limits (bucket, window_started_at, hits) values (${bucket}, now(), 1)
    on conflict (bucket) do update set
      hits = case when rate_limits.window_started_at < now() - make_interval(secs => ${windowSeconds})
                  then 1 else rate_limits.hits + 1 end,
      window_started_at = case when rate_limits.window_started_at < now() - make_interval(secs => ${windowSeconds})
                  then now() else rate_limits.window_started_at end
    returning hits`);
  const hits = rows[0]?.hits ?? 0;
  return hits <= limit;
}
