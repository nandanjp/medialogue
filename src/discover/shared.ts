/** What the discover API returns. Shared with the SPA, so it imports only types. */
import type { SearchResult } from "../catalog/shared.ts";

export type RowKey = "airing-kdrama" | "airing-anime" | "airing-cdrama" | "trending-tv" | "trending-movie" | "theatres";

export type DiscoverRow = { key: RowKey; title: string; subtitle: string; items: SearchResult[] };

/** A row of TMDB's recommendations for a title in someone's library, without what is in it already. */
export type ForYouRow = {
  /** The title the row is for; `watching` words it "Because you're watching", else "Because you watched". */
  because: { kind: "tv" | "movie"; externalId: number; name: string; watching: boolean };
  items: SearchResult[];
};

/** The two Home shows under "Continue watching". */
export const HOME_ROWS: RowKey[] = ["airing-kdrama", "airing-anime"];

/** What can be browsed (step 11): each a slice of TMDB's catalogue, labelled as this app labels titles. */
export const BROWSE_KINDS = ["kdrama", "cdrama", "jdrama", "thai", "anime", "anime-film", "series", "film"] as const;
export type BrowseKind = (typeof BROWSE_KINDS)[number];

export const BROWSE_KIND_LABELS: Record<BrowseKind, string> = {
  kdrama: "K-dramas",
  cdrama: "C-dramas",
  jdrama: "J-dramas",
  thai: "Thai dramas",
  anime: "Anime",
  "anime-film": "Anime films",
  series: "All series",
  film: "Films",
};

/** Whether a kind is series (TV) or films, which have different genres and no "still airing". */
export const browseType = (kind: BrowseKind): "tv" | "movie" => (kind === "film" || kind === "anime-film" ? "movie" : "tv");

export const BROWSE_SORTS = ["popular", "rating", "newest", "upcoming"] as const;
export type BrowseSort = (typeof BROWSE_SORTS)[number];

export type BrowseFilters = {
  kind: BrowseKind;
  genres: number[];
  from: number | null;
  to: number | null;
  airing: boolean;
  /** TMDB's average, out of 10. */
  rating: number | null;
  sort: BrowseSort;
};

export type Genre = { id: number; name: string };
