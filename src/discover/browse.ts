import type { SearchPage } from "../catalog/shared.ts";
import { genreList, listPage } from "../catalog/tmdb.ts";
import { themeKeywords } from "./themes.ts";
import { browseType, type BrowseFilters, type BrowseKind, type Genre } from "./shared.ts";

const NOT_DRAMA = "16,10762,10763,10764,10767"; // animation, kids, news, reality, talk
const drama = (country: string, language: string) => ({ with_origin_country: country, with_original_language: language, without_genres: NOT_DRAMA });

/** Each kind as TMDB's discover filters: the same reading as `labelFor` in reverse (ADR-0006). */
const KIND_PARAMS: Record<BrowseKind, Record<string, string>> = {
  kdrama: drama("KR", "ko"),
  cdrama: drama("CN", "zh"),
  jdrama: drama("JP", "ja"),
  thai: drama("TH", "th"),
  anime: { with_genres: "16", with_original_language: "ja" },
  "anime-film": { with_genres: "16", with_original_language: "ja" },
  series: { without_genres: "10763,10764,10767" },
  film: {},
};

/**
 * The fewest votes a title needs to be listed. Without a floor, popular lists
 * fill with variety shows nobody has rated, and "best rated" with 9.8 from five
 * votes (measured 2026-12-05). Rating needs a higher floor, scaled down for the
 * smaller catalogues, which would otherwise come back nearly empty.
 */
function voteFloor(f: BrowseFilters): number {
  // Nothing unreleased has votes yet.
  if (f.sort === "upcoming") return 0;
  if (f.sort !== "rating") return 10;
  return f.kind === "thai" || f.kind === "jdrama" || f.kind === "cdrama" ? 20 : 100;
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** `themes` are each chosen theme's TMDB keyword ids (see themes.ts): a title must carry one of each theme's. */
export function browseParams(f: BrowseFilters, page: number, themes: number[][] = []): Record<string, string> {
  const tv = browseType(f.kind) === "tv";
  const dateField = tv ? "first_air_date" : "primary_release_date";
  const base = { ...KIND_PARAMS[f.kind] };
  if (f.genres.length > 0) {
    // A kind that already requires a genre (anime) keeps it alongside the chosen ones.
    base.with_genres = [...new Set([...(base.with_genres?.split(",") ?? []), ...f.genres.map(String)])].join(",");
  }
  return {
    ...base,
    // Coming soon is soonest first; among titles with no votes, popularity says nothing yet.
    sort_by: f.sort === "rating" ? "vote_average.desc" : f.sort === "newest" ? `${dateField}.desc` : f.sort === "upcoming" ? `${dateField}.asc` : "popularity.desc",
    "vote_count.gte": String(voteFloor(f)),
    page: String(page),
    // Coming soon starts tomorrow; a chosen "from" later than that still applies.
    ...(f.sort === "upcoming" ? { [`${dateField}.gte`]: f.from !== null && `${f.from}-01-01` > day(1) ? `${f.from}-01-01` : day(1) } : f.from === null ? {} : { [`${dateField}.gte`]: `${f.from}-01-01` }),
    // Newest first would otherwise lead with titles announced for years ahead.
    ...(f.to !== null ? { [`${dateField}.lte`]: `${f.to}-12-31` } : f.sort === "newest" ? { [`${dateField}.lte`]: day(0) } : {}),
    // Still airing means an episode within two weeks either side of today. TMDB's
    // "Returning Series" status is too rarely set for Korean shows to use.
    ...(tv && f.airing ? { "air_date.gte": day(-14), "air_date.lte": day(14) } : {}),
    ...(f.rating === null ? {} : { "vote_average.gte": String(f.rating) }),
    // A comma is TMDB's "and", a bar its "or": every chosen theme, by any of its keywords.
    ...(themes.length === 0 ? {} : { with_keywords: themes.map((ids) => ids.join("|")).join(",") }),
  };
}

/** TMDB serves at most 500 pages of any list, whatever it says the total is. */
const MAX_PAGES = 500;

export async function browse(f: BrowseFilters, page: number): Promise<SearchPage> {
  // A theme TMDB has no keyword for is left out, rather than emptying the list.
  const themes = (await Promise.all(f.themes.map(themeKeywords))).filter((ids) => ids.length > 0);
  const result = await listPage(`/discover/${browseType(f.kind)}`, browseParams(f, page, themes), browseType(f.kind));
  return { ...result, totalPages: Math.min(result.totalPages, MAX_PAGES) };
}

/** TMDB's genres hardly ever change; each process asks once a day. Losing this on a restart costs one call. */
const genreCache = new Map<"tv" | "movie", { at: number; genres: Genre[] }>();

export async function genres(type: "tv" | "movie"): Promise<Genre[]> {
  const hit = genreCache.get(type);
  if (hit !== undefined && Date.now() - hit.at < 86_400_000) return hit.genres;
  // Kids, news, reality and talk are never what someone browsing dramas is after.
  const list = (await genreList(type)).filter((g) => ![10762, 10763, 10764, 10767].includes(g.id));
  genreCache.set(type, { at: Date.now(), genres: list });
  return list;
}
