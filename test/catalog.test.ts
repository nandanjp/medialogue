import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { seasons, titles } from "../src/db/schema.ts";
import { labelFor, type SearchPage, type TitleDetail } from "../src/catalog/shared.ts";
import { get, migrate, needsDb, signedIn, type Person } from "./helpers.ts";

process.env.TMDB_READ_TOKEN ??= "test-tmdb-token";

/** A fresh TMDB id per test, so cached rows from one test never answer another. */
const freshId = () => 900_000_000 + Math.floor(Math.random() * 99_000_000);

const tvBody = (id: number, overrides: Record<string, unknown> = {}) => ({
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
  ],
  ...overrides,
});

type Reply = { status?: number; body?: unknown } | "unreachable";

/** Stands in for TMDB, routed by path; records every request. */
function tmdbReplies(t: TestContext, route: (path: string) => Reply) {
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("catalogue", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });

  test("signed out, the catalogue is closed", async () => {
    assert.equal((await get("/api/catalog/search?q=x")).status, 401);
    assert.equal((await get("/api/catalog/tv/1")).status, 401);
  });

  test("search keeps what can be watched and sends the token server-side only", async (t) => {
    const calls = tmdbReplies(t, () => ({
      body: {
        page: 1,
        total_pages: 1,
        results: [
          { media_type: "tv", id: 1, name: "A Show", original_name: "A Show", first_air_date: "2021-09-17", poster_path: "/a.jpg", origin_country: ["KR"], original_language: "ko", genre_ids: [18] },
          { media_type: "person", id: 2, name: "An Actor" },
          { media_type: "movie", id: 3, title: "A Film", original_title: "Un Film", release_date: "", poster_path: null, original_language: "fr", genre_ids: [16] },
        ],
      },
    }));

    const res = await get("/api/catalog/search?q=a%20show", me.cookie);
    assert.equal(res.status, 200);
    const page = (await res.json()) as SearchPage;
    assert.deepEqual(page.results.map((r) => [r.kind, r.name, r.year, r.animation]), [
      ["tv", "A Show", 2021, false],
      ["movie", "A Film", null, true],
    ]);
    assert.equal(calls[0]!.url.searchParams.get("query"), "a show");
    assert.equal(calls[0]!.url.searchParams.get("include_adult"), "false");
    assert.equal(calls[0]!.auth, "Bearer test-tmdb-token");
    assert.doesNotMatch(JSON.stringify(page), /test-tmdb-token/);
  });

  test("an empty or oversized search is refused before reaching TMDB", async (t) => {
    const calls = tmdbReplies(t, () => ({ body: {} }));
    assert.equal((await get("/api/catalog/search?q=%20%20", me.cookie)).status, 400);
    assert.equal((await get(`/api/catalog/search?q=${"x".repeat(201)}`, me.cookie)).status, 400);
    assert.equal(calls.length, 0);
  });

  test("TMDB failing or answering nonsense is a 502, not a crash", async (t) => {
    tmdbReplies(t, () => ({ status: 500 }));
    assert.equal((await get("/api/catalog/search?q=x", me.cookie)).status, 502);
    t.mock.restoreAll();
    tmdbReplies(t, () => ({ body: { results: "not a list" } }));
    assert.equal((await get("/api/catalog/search?q=x", me.cookie)).status, 502);
    t.mock.restoreAll();
    tmdbReplies(t, () => "unreachable");
    assert.equal((await get("/api/catalog/search?q=x", me.cookie)).status, 502);
  });

  test("searching is limited per person, and one person's limit is not another's", async (t) => {
    tmdbReplies(t, () => ({ body: { page: 1, total_pages: 0, results: [] } }));
    const greedy = await signedIn();
    const other = await signedIn();
    let last = 0;
    for (let i = 0; i < 61; i += 1) last = (await get("/api/catalog/search?q=x", greedy.cookie)).status;
    assert.equal(last, 429);
    assert.equal((await get("/api/catalog/search?q=x", other.cookie)).status, 200);
  });

  test("a title is fetched once, then served from the cache", async (t) => {
    const id = freshId();
    const calls = tmdbReplies(t, () => ({ body: tvBody(id) }));

    const first = (await (await get(`/api/catalog/tv/${id}`, me.cookie)).json()) as TitleDetail;
    assert.equal(first.name, "Test Drama");
    assert.deepEqual(first.seasons.map((s) => s.number), [1, 0], "specials last");
    assert.equal(first.episodeCount, 16);

    const second = (await (await get(`/api/catalog/tv/${id}`, me.cookie)).json()) as TitleDetail;
    assert.deepEqual(second, first);
    assert.equal(calls.length, 1);
  });

  test("a stale title answers from the cache and is refreshed behind the response", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id) }));
    await get(`/api/catalog/tv/${id}`, me.cookie);
    await getDb().update(titles).set({ fetchedAt: sql`now() - interval '8 days'` }).where(eq(titles.externalId, id));

    t.mock.restoreAll();
    const seasonTwo = { season_number: 2, name: "Season 2", episode_count: 8, air_date: "2027-01-01", poster_path: null };
    const calls = tmdbReplies(t, () => ({ body: tvBody(id, { number_of_seasons: 2, number_of_episodes: 24, seasons: [...tvBody(id).seasons, seasonTwo] }) }));

    const stale = (await (await get(`/api/catalog/tv/${id}`, me.cookie)).json()) as TitleDetail;
    assert.equal(stale.episodeCount, 16, "answered with what was cached");
    await settle();
    assert.equal(calls.length, 1, "refreshed once");

    const fresh = (await (await get(`/api/catalog/tv/${id}`, me.cookie)).json()) as TitleDetail;
    assert.equal(fresh.episodeCount, 24);
    assert.deepEqual(fresh.seasons.map((s) => s.number), [1, 2, 0]);
  });

  test("a show still airing goes stale after a day, not a week", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id, { in_production: true, status: "Returning Series" }) }));
    await get(`/api/catalog/tv/${id}`, me.cookie);
    await getDb().update(titles).set({ fetchedAt: sql`now() - interval '25 hours'` }).where(eq(titles.externalId, id));
    t.mock.restoreAll();
    const calls = tmdbReplies(t, () => ({ body: tvBody(id, { in_production: true }) }));
    await get(`/api/catalog/tv/${id}`, me.cookie);
    await settle();
    assert.equal(calls.length, 1);
  });

  test("with TMDB down, a cached title is still served; an uncached one is a 502", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id) }));
    await get(`/api/catalog/tv/${id}`, me.cookie);
    await getDb().update(titles).set({ fetchedAt: sql`now() - interval '30 days'` }).where(eq(titles.externalId, id));

    t.mock.restoreAll();
    tmdbReplies(t, () => "unreachable");
    const res = await get(`/api/catalog/tv/${id}`, me.cookie);
    assert.equal(res.status, 200);
    await settle();
    const [row] = await getDb().select().from(titles).where(eq(titles.externalId, id));
    assert.ok(row !== undefined, "a failed refresh keeps the row");
    assert.equal((await getDb().select().from(seasons).where(eq(seasons.titleId, row.id))).length, 2);

    assert.equal((await get(`/api/catalog/tv/${freshId()}`, me.cookie)).status, 502);
  });

  test("an unknown title or kind is a 404", async (t) => {
    tmdbReplies(t, () => ({ status: 404, body: { success: false, status_code: 34 } }));
    assert.equal((await get(`/api/catalog/tv/${freshId()}`, me.cookie)).status, 404);
    assert.equal((await get("/api/catalog/book/1", me.cookie)).status, 404);
    assert.equal((await get("/api/catalog/tv/-1", me.cookie)).status, 404);
  });

  test("a film keeps its runtime and has no seasons", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({
      body: { id, title: "A Film", original_title: "기생충", overview: "", poster_path: null, backdrop_path: null, release_date: "2019-05-30", status: "Released", genres: [], production_countries: [{ iso_3166_1: "KR" }], original_language: "ko", runtime: 133 },
    }));
    const film = (await (await get(`/api/catalog/movie/${id}`, me.cookie)).json()) as TitleDetail;
    assert.equal(film.runtimeMinutes, 133);
    assert.deepEqual(film.seasons, []);
    assert.deepEqual(film.originCountries, ["KR"]);
    const rows = await getDb().select().from(titles).where(and(eq(titles.kind, "movie"), eq(titles.externalId, id)));
    assert.equal(rows.length, 1);
  });
});

test("labels come from language, country and genre", () => {
  const t = (kind: "tv" | "movie", originCountries: string[], originalLanguage: string, animation = false) => labelFor({ kind, originCountries, originalLanguage, animation });
  assert.equal(t("tv", ["KR"], "ko"), "K-drama");
  assert.equal(t("tv", ["JP"], "ja", true), "Anime");
  assert.equal(t("movie", ["JP"], "ja", true), "Anime");
  assert.equal(t("tv", ["JP"], "ja"), "J-drama");
  assert.equal(t("tv", ["CN"], "zh"), "C-drama");
  assert.equal(t("tv", ["US"], "en", true), "Animated series");
  assert.equal(t("tv", ["US"], "en"), "Series");
  assert.equal(t("movie", ["KR"], "ko"), "Film");
});
