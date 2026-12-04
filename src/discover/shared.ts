/** What the discover API returns. Shared with the SPA, so it imports only types. */
import type { SearchResult } from "../catalog/shared.ts";

export type RowKey = "airing-kdrama" | "airing-anime" | "airing-cdrama" | "trending-tv" | "trending-movie" | "theatres";

export type DiscoverRow = { key: RowKey; title: string; subtitle: string; items: SearchResult[] };

/** The two Home shows under "Continue watching". */
export const HOME_ROWS: RowKey[] = ["airing-kdrama", "airing-anime"];
