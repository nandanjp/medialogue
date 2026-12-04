import type { TestContext } from "node:test";

process.env.TMDB_READ_TOKEN ??= "test-tmdb-token";

/** A fresh TMDB id per test, so cached rows from one test never answer another. */
export const freshId = () => 900_000_000 + Math.floor(Math.random() * 99_000_000);

type TvSeason = { season_number: number; name: string; episode_count: number; air_date: string | null; poster_path: string | null };

/** A show shaped like TMDB's real response (fields observed 2026-12-04); specials as season 0. */
export const tvBody = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  name: "Test Drama",
  original_name: "테스트 드라마",
  overview: "Two strangers, one border.",
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
  first_air_date: "2019-12-14",
  status: "Ended",
  in_production: false,
  next_episode_to_air: null,
  genres: [{ id: 18, name: "Drama" }],
  origin_country: ["KR"],
  original_language: "ko",
  number_of_seasons: 1,
  number_of_episodes: 16,
  episode_run_time: [],
  seasons: [
    { season_number: 0, name: "Specials", episode_count: 6, air_date: "2020-01-04", poster_path: null },
    { season_number: 1, name: "Season 1", episode_count: 16, air_date: "2019-12-14", poster_path: "/s1.jpg" },
  ] as TvSeason[],
  ...overrides,
});

export const season = (n: number, episodes: number): TvSeason => ({ season_number: n, name: `Season ${n}`, episode_count: episodes, air_date: null, poster_path: null });

export const movieBody = (id: number) => ({
  id,
  title: "A Film",
  original_title: "기생충",
  overview: "",
  poster_path: null,
  backdrop_path: null,
  release_date: "2019-05-30",
  status: "Released",
  genres: [],
  production_countries: [{ iso_3166_1: "KR" }],
  original_language: "ko",
  runtime: 133,
});

type Reply = { status?: number; body?: unknown } | "unreachable";

/** Stands in for TMDB, routed by path; records every request. */
export function tmdbReplies(t: TestContext, route: (path: string) => Reply) {
  const calls: { url: URL; auth: string | null }[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL | string, init?: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, auth: new Headers(init?.headers).get("authorization") });
    const reply = route(url.pathname.replace("/3", ""));
    if (reply === "unreachable") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: { "content-type": "application/json" } });
  });
  return calls;
}
