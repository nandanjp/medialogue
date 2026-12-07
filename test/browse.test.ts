import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { SearchPage } from "../src/catalog/shared.ts";
import { browseParams } from "../src/discover/browse.ts";
import { forgetThemes } from "../src/discover/themes.ts";
import type { BrowseFilters, Genre } from "../src/discover/shared.ts";
import { get, migrate, needsDb, signedIn, type Person } from "./helpers.ts";
import { tmdbReplies } from "./tmdb.ts";

const base: BrowseFilters = { kind: "kdrama", genres: [], themes: [], from: null, to: null, airing: false, rating: null, sort: "popular" };
const today = new Date().toISOString().slice(0, 10);

test("a kind becomes TMDB's filters, with a vote floor so unrated shows stay out", () => {
  const p = browseParams(base, 1);
  assert.deepEqual([p.with_origin_country, p.with_original_language, p.sort_by, p["vote_count.gte"]], ["KR", "ko", "popularity.desc", "10"]);
  assert.match(p.without_genres!, /16/, "a K-drama is not animated");
  assert.equal(browseParams({ ...base, sort: "rating" }, 1)["vote_count.gte"], "100");
  assert.equal(browseParams({ ...base, kind: "thai", sort: "rating" }, 1)["vote_count.gte"], "20", "smaller catalogues get a lower floor");
});

test("chosen genres are added to a kind's own, not swapped for them", () => {
  assert.equal(browseParams({ ...base, kind: "anime", genres: [10765] }, 1).with_genres, "16,10765");
  assert.equal(browseParams({ ...base, genres: [18, 35] }, 1).with_genres, "18,35");
});

test("years, rating, still airing and newest map to the right dates", () => {
  const p = browseParams({ ...base, from: 2015, to: 2019, rating: 8 }, 3);
  assert.deepEqual([p["first_air_date.gte"], p["first_air_date.lte"], p["vote_average.gte"], p.page], ["2015-01-01", "2019-12-31", "8", "3"]);
  const airing = browseParams({ ...base, airing: true }, 1);
  assert.ok(airing["air_date.gte"]! < today && airing["air_date.lte"]! > today);
  const film = browseParams({ ...base, kind: "film", airing: true, sort: "newest" }, 1);
  assert.equal(film["air_date.gte"], undefined, "films are never 'still airing'");
  assert.equal(film.sort_by, "primary_release_date.desc");
  assert.equal(film["primary_release_date.lte"], today, "newest does not lead with films years away");
});

test("every chosen theme is required, each by any of its keywords", () => {
  assert.equal(browseParams(base, 1, [[9840], [9748, 1]]).with_keywords, "9840,9748|1", "each theme by any of its keywords, every theme");
  assert.equal(browseParams(base, 1).with_keywords, undefined);
});

test("coming soon is soonest first from tomorrow, with no vote floor, and a later 'from' still counts", () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const p = browseParams({ ...base, sort: "upcoming" }, 1);
  assert.deepEqual([p.sort_by, p["first_air_date.gte"], p["vote_count.gte"]], ["first_air_date.asc", tomorrow, "0"]);
  assert.equal(browseParams({ ...base, kind: "film", sort: "upcoming" }, 1)["primary_release_date.gte"], tomorrow);
  assert.equal(browseParams({ ...base, sort: "upcoming", from: 2099 }, 1)["first_air_date.gte"], "2099-01-01");
  assert.equal(browseParams({ ...base, sort: "upcoming", from: 2001 }, 1)["first_air_date.gte"], tomorrow, "an earlier 'from' cannot reach into the past");
});

describe("browse", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });

  test("signed out, browsing is closed", async () => {
    assert.equal((await get("/api/discover/browse?kind=kdrama")).status, 401);
  });

  test("filters that make no sense are refused before TMDB is asked", async (t) => {
    const calls = tmdbReplies(t, () => ({ body: { page: 1, total_pages: 1, results: [] } }));
    for (const q of ["", "kind=books", "kind=kdrama&themes=pirates", "kind=kdrama&themes=romance,revenge,school,medical", "kind=kdrama&from=2020&to=2010", "kind=kdrama&rating=7.3", "kind=kdrama&genres=18;drop", "kind=kdrama&genres=a", "kind=kdrama&page=501", "kind=kdrama&sort=random", "kind=kdrama&airing=yes"]) {
      assert.equal((await get(`/api/discover/browse?${q}`, me.cookie)).status, 400, q);
    }
    assert.equal(calls.length, 0);
  });

  test("a browse returns a page of titles, at most 500 pages deep", async (t) => {
    const calls = tmdbReplies(t, () => ({ body: { page: 2, total_pages: 1001, results: [{ id: 1, title: "A Film", release_date: "2025-01-01", poster_path: null, original_language: "en", genre_ids: [] }] } }));
    const res = (await (await get("/api/discover/browse?kind=film&sort=newest&page=2&genres=28,12", me.cookie)).json()) as SearchPage;
    assert.equal(calls[0]!.url.pathname, "/3/discover/movie");
    assert.equal(calls[0]!.url.searchParams.get("with_genres"), "28,12");
    assert.deepEqual([res.page, res.totalPages, res.results[0]!.kind], [2, 500, "movie"]);
  });

  test("themes become TMDB's keywords, looked up by name once, and one TMDB has no keyword for narrows nothing", async (t) => {
    forgetThemes();
    const calls = tmdbReplies(t, (path) => {
      if (path === "/search/keyword") return { body: { results: [{ id: 9840, name: "romance" }, { id: 1, name: "romance novel" }] } };
      return { body: { page: 1, total_pages: 1, results: [] } };
    });
    await get("/api/discover/browse?kind=kdrama&themes=romance", me.cookie);
    await get("/api/discover/browse?kind=kdrama&themes=romance&page=2", me.cookie);
    const discovers = calls.filter((c) => c.url.pathname === "/3/discover/tv");
    assert.equal(discovers[0]!.url.searchParams.get("with_keywords"), "9840", "the keyword named exactly, not one that only starts the same");
    assert.equal(calls.filter((c) => c.url.pathname === "/3/search/keyword").length, 1, "looked up once, then remembered");

    forgetThemes();
    const unknown = tmdbReplies(t, (path) => (path === "/search/keyword" ? { body: { results: [] } } : { body: { page: 1, total_pages: 1, results: [] } }));
    assert.equal((await get("/api/discover/browse?kind=kdrama&themes=revenge", me.cookie)).status, 200);
    assert.equal(unknown.find((c) => c.url.pathname === "/3/discover/tv")!.url.searchParams.get("with_keywords"), null);
  });

  test("TMDB failing is a 502", async (t) => {
    tmdbReplies(t, () => ({ status: 503 }));
    assert.equal((await get("/api/discover/browse?kind=anime", me.cookie)).status, 502);
  });

  test("genres leave out what nobody browsing dramas is after", async (t) => {
    tmdbReplies(t, () => ({ body: { genres: [{ id: 18, name: "Drama" }, { id: 10762, name: "Kids" }, { id: 10767, name: "Talk" }, { id: 35, name: "Comedy" }] } }));
    const list = (await (await get("/api/discover/genres?type=tv", me.cookie)).json()) as Genre[];
    assert.deepEqual(list.map((g) => g.name), ["Drama", "Comedy"]);
    assert.equal((await get("/api/discover/genres?type=books", me.cookie)).status, 400);
  });
});
