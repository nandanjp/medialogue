import { z } from "zod";
import { tmdbReadToken } from "../config.ts";
import type { CatalogKind, PersonResult, SearchPage, SearchResult, Season, TitleDetail } from "./shared.ts";

const BASE = "https://api.themoviedb.org/3";
const ANIMATION_GENRE = 16;

export class TmdbNotFound extends Error {}
/** Down, slow, refusing the token, or answering something we cannot read. */
export class TmdbUnavailable extends Error {}

async function tmdb(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const url = new URL(`${BASE}${path}`);
  url.search = new URLSearchParams({ language: "en-US", ...params }).toString();
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { authorization: `Bearer ${tmdbReadToken()}`, accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
  } catch (e: unknown) {
    throw new TmdbUnavailable(`TMDB unreachable: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (res.status === 404) throw new TmdbNotFound(path);
  if (!res.ok) throw new TmdbUnavailable(`TMDB ${path} answered ${res.status}`);
  return res.json();
}

/** Parsed rather than trusted: a renamed field should fail here, loudly, not render as blank. */
function parse<T>(schema: z.ZodType<T>, body: unknown, what: string): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new TmdbUnavailable(`unexpected ${what} from TMDB: ${result.error.message}`);
  return result.data;
}

const text = z.string().nullish().transform((v) => v ?? "");
const path = z.string().nullish().transform((v) => v ?? null);
/** TMDB sends "" for an unknown date. */
const date = z.string().nullish().transform((v) => (v === undefined || v === null || v === "" ? null : v));
const yearOf = (d: string | null): number | null => (d === null ? null : Number(d.slice(0, 4)) || null);

const searchSchema = z.object({
  page: z.number(),
  total_pages: z.number(),
  results: z.array(
    z.looseObject({
      media_type: z.string().optional(),
      id: z.number(),
      name: z.string().optional(),
      title: z.string().optional(),
      original_name: z.string().optional(),
      original_title: z.string().optional(),
      first_air_date: date,
      release_date: date,
      poster_path: path,
      backdrop_path: path,
      origin_country: z.array(z.string()).optional(),
      original_language: text,
      genre_ids: z.array(z.number()).optional(),
      overview: text,
      vote_average: z.number().nullish(),
      vote_count: z.number().nullish(),
      // A person's own fields, when a search finds one.
      profile_path: path,
      known_for_department: text,
      known_for: z.array(z.looseObject({ name: z.string().optional(), title: z.string().optional() })).optional(),
    }),
  ),
});

type ListResult = z.infer<typeof searchSchema>["results"][number];

/**
 * One result as this app shows it. `kind` is the result's own `media_type` where
 * TMDB gives one (search, trending), or the list's when it does not (discover).
 * People, and anything else that cannot be watched, are dropped.
 */
function toResult(r: ListResult, kind: CatalogKind | null): SearchResult[] {
  const type = r.media_type ?? kind;
  if (type !== "tv" && type !== "movie") return [];
  const name = r.name ?? r.title ?? "";
  const firstAired = type === "tv" ? r.first_air_date : r.release_date;
  const votes = r.vote_count ?? 0;
  return [{
    kind: type,
    externalId: r.id,
    name,
    originalName: r.original_name ?? r.original_title ?? name,
    year: yearOf(firstAired),
    posterPath: r.poster_path,
    originCountries: r.origin_country ?? [],
    originalLanguage: r.original_language,
    animation: (r.genre_ids ?? []).includes(ANIMATION_GENRE),
    firstAired,
    // TMDB answers 0 for "no votes"; that is no score, not a score of nought.
    score: votes > 0 && typeof r.vote_average === "number" ? Math.round(r.vote_average * 10) / 10 : null,
    votes,
    genreIds: r.genre_ids ?? [],
    overview: r.overview,
    backdropPath: r.backdrop_path,
  }];
}

export async function search(query: string, page: number): Promise<SearchPage> {
  const body = parse(searchSchema, await tmdb("/search/multi", { query, page: String(page), include_adult: "false" }), "search");
  // People come on the first page only: later pages are for more titles.
  const people: PersonResult[] =
    page !== 1
      ? []
      : body.results
          .filter((r) => r.media_type === "person")
          .map((r) => ({
            id: r.id,
            name: r.name ?? "",
            profilePath: r.profile_path,
            department: r.known_for_department,
            knownFor: (r.known_for ?? []).map((k) => k.name ?? k.title ?? "").filter((n) => n !== "").slice(0, 3),
          }));
  return { page: body.page, totalPages: body.total_pages, results: body.results.flatMap((r) => toResult(r, null)), people };
}

/** A page of one of TMDB's lists (discover, trending, now playing). `kind` names what a discover list holds. */
export async function listPage(path: string, params: Record<string, string>, kind: CatalogKind | null): Promise<SearchPage> {
  const body = parse(searchSchema, await tmdb(path, { include_adult: "false", ...params }), "list");
  return { page: body.page, totalPages: body.total_pages, results: body.results.flatMap((r) => toResult(r, kind)) };
}

/** TMDB's "if you liked this" for one title: its first page, as list results. */
export async function recommendations(kind: CatalogKind, externalId: number): Promise<SearchResult[]> {
  return (await listPage(`/${kind}/${externalId}/recommendations`, {}, kind)).results;
}

const genres = z.array(z.object({ id: z.number(), name: z.string() })).nullish().transform((v) => v ?? []);

const tvSchema = z.object({
  id: z.number(),
  name: z.string(),
  original_name: text,
  overview: text,
  poster_path: path,
  backdrop_path: path,
  first_air_date: date,
  status: z.string().nullish(),
  in_production: z.boolean().nullish(),
  next_episode_to_air: z.unknown().nullish(),
  genres,
  origin_country: z.array(z.string()).nullish(),
  original_language: text,
  number_of_seasons: z.number().nullish(),
  number_of_episodes: z.number().nullish(),
  episode_run_time: z.array(z.number()).nullish(),
  seasons: z
    .array(z.object({ season_number: z.number(), name: text, episode_count: z.number().nullish(), air_date: date, poster_path: path }))
    .nullish()
    .transform((v) => v ?? []),
});

const movieSchema = z.object({
  id: z.number(),
  title: z.string(),
  original_title: text,
  overview: text,
  poster_path: path,
  backdrop_path: path,
  release_date: date,
  status: z.string().nullish(),
  genres,
  origin_country: z.array(z.string()).nullish(),
  production_countries: z.array(z.object({ iso_3166_1: z.string() })).nullish(),
  original_language: text,
  runtime: z.number().nullish(),
});

const bySpecialsLast = (a: Season, b: Season) => (a.number === 0 ? 1 : b.number === 0 ? -1 : a.number - b.number);

export async function details(kind: CatalogKind, externalId: number): Promise<TitleDetail> {
  if (kind === "tv") {
    const t = parse(tvSchema, await tmdb(`/tv/${externalId}`), "tv details");
    return {
      kind,
      externalId: t.id,
      name: t.name,
      originalName: t.original_name || t.name,
      overview: t.overview,
      posterPath: t.poster_path,
      backdropPath: t.backdrop_path,
      releasedOn: t.first_air_date,
      status: t.status ?? null,
      // Still being made, or something already scheduled.
      airing: t.in_production === true || (t.next_episode_to_air !== null && t.next_episode_to_air !== undefined),
      genres: t.genres.map((g) => g.name),
      originCountries: t.origin_country ?? [],
      originalLanguage: t.original_language,
      animation: t.genres.some((g) => g.id === ANIMATION_GENRE),
      runtimeMinutes: t.episode_run_time?.[0] ?? null,
      seasonCount: t.number_of_seasons ?? null,
      episodeCount: t.number_of_episodes ?? null,
      seasons: t.seasons
        .map((s) => ({ number: s.season_number, name: s.name, episodeCount: s.episode_count ?? 0, airDate: s.air_date, posterPath: s.poster_path }))
        .sort(bySpecialsLast),
    };
  }

  const m = parse(movieSchema, await tmdb(`/movie/${externalId}`), "movie details");
  return {
    kind,
    externalId: m.id,
    name: m.title,
    originalName: m.original_title || m.title,
    overview: m.overview,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    releasedOn: m.release_date,
    status: m.status ?? null,
    airing: false,
    genres: m.genres.map((g) => g.name),
    originCountries: m.origin_country ?? m.production_countries?.map((c) => c.iso_3166_1) ?? [],
    originalLanguage: m.original_language,
    animation: m.genres.some((g) => g.id === ANIMATION_GENRE),
    runtimeMinutes: m.runtime ?? null,
    seasonCount: null,
    episodeCount: null,
    seasons: [],
  };
}

const imagesSchema = z.object({ backdrops: z.array(z.object({ file_path: z.string(), iso_639_1: z.string().nullish() })) });

/**
 * A title's stills for a review's header, in TMDB's order but with text-free
 * ones first: a still with a title burnt into it fights the review's heading.
 */
export async function backdrops(kind: CatalogKind, externalId: number): Promise<string[]> {
  const body = parse(imagesSchema, await tmdb(`/${kind}/${externalId}/images`, { include_image_language: "null,en" }), "images");
  const textFree = body.backdrops.filter((b) => b.iso_639_1 == null);
  const lettered = body.backdrops.filter((b) => b.iso_639_1 != null);
  return [...textFree, ...lettered].slice(0, 24).map((b) => b.file_path);
}

const keywordSearchSchema = z.object({ results: z.array(z.object({ id: z.number(), name: z.string() })) });

/** TMDB's keywords named like `name`: its keyword search's first page. */
export async function searchKeywords(name: string): Promise<{ id: number; name: string }[]> {
  return parse(keywordSearchSchema, await tmdb("/search/keyword", { query: name }), "keywords").results;
}

const genreListSchema = z.object({ genres: z.array(z.object({ id: z.number(), name: z.string() })) });

export async function genreList(type: "tv" | "movie"): Promise<{ id: number; name: string }[]> {
  return parse(genreListSchema, await tmdb(`/genre/${type}/list`), "genres").genres;
}
