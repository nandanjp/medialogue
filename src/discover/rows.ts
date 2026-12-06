import type { CatalogKind, SearchResult } from "../catalog/shared.ts";
import { listPage } from "../catalog/tmdb.ts";
import type { RowKey } from "./shared.ts";

/**
 * The Discover page's rows: what each is called and which of TMDB's lists it is.
 * The "airing" rows keep what has an episode this week, started in the last five
 * years and is not for children — without the last two, decades-long children's
 * shows (Doraemon, Detective Conan) fill the anime row (measured 2026-12-05).
 */

type Row = {
  title: string;
  subtitle: string;
  /** Whether the row changes with the date, and so is cached per day. */
  daily: boolean;
  fetch: () => Promise<SearchResult[]>;
};

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const NEWS_REALITY_TALK = "10763,10764,10767";
const KIDS = "10762";
const ANIMATION = "16";

/** On air this week, recent, and grown-up; `extra` narrows it to one kind. */
const airing = (extra: Record<string, string>) => async () =>
  (
    await listPage(
      "/discover/tv",
      {
        "air_date.gte": day(-1),
        "air_date.lte": day(7),
        "first_air_date.gte": day(-5 * 365),
        sort_by: "popularity.desc",
        ...extra,
      },
      "tv",
    )
  ).results;

const list = (path: string, params: Record<string, string>, kind: CatalogKind | null) => async () => (await listPage(path, params, kind)).results;

export const ROWS: Record<RowKey, Row> = {
  "airing-kdrama": {
    title: "K-dramas airing this week",
    subtitle: "New episodes in the next seven days",
    daily: true,
    fetch: airing({ with_origin_country: "KR", with_original_language: "ko", without_genres: `${ANIMATION},${KIDS},${NEWS_REALITY_TALK}` }),
  },
  "airing-anime": {
    title: "Anime this season",
    subtitle: "Airing now, started in the last few years",
    daily: true,
    fetch: airing({ with_genres: ANIMATION, with_original_language: "ja", without_genres: KIDS }),
  },
  "airing-cdrama": {
    title: "C-dramas airing this week",
    subtitle: "New episodes in the next seven days",
    daily: true,
    fetch: airing({ with_origin_country: "CN", with_original_language: "zh", without_genres: `${ANIMATION},${KIDS},${NEWS_REALITY_TALK}` }),
  },
  "trending-tv": { title: "Trending shows", subtitle: "Most watched on TMDB this week", daily: false, fetch: list("/trending/tv/week", {}, "tv") },
  "trending-movie": { title: "Trending films", subtitle: "Most watched on TMDB this week", daily: false, fetch: list("/trending/movie/week", {}, "movie") },
  theatres: { title: "In theatres", subtitle: "Now playing in Canada", daily: true, fetch: list("/movie/now_playing", { region: "CA" }, "movie") },
};

export const ROW_KEYS = Object.keys(ROWS) as RowKey[];
/** Versioned, so a change to what an item holds is never served from rows cached before it (v2: score, genres, overview, backdrop). */
const VERSION = "v2";
export const cacheKey = (key: RowKey) => (ROWS[key].daily ? `${VERSION}:${key}:${day(0)}` : `${VERSION}:${key}`);
