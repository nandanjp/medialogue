import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { discoverRows } from "../src/db/schema.ts";
import type { TestContext } from "node:test";
import type { DiscoverRow, ForYouRow } from "../src/discover/shared.ts";
import { get, migrate, needsDb, send, signedIn, type Person } from "./helpers.ts";
import { freshId, tmdbReplies, tvBody } from "./tmdb.ts";

/** A list page as TMDB's discover and trending endpoints shape it. */
const page = (n: number, extra: Record<string, unknown> = {}) => ({
  page: 1,
  total_pages: 1,
  results: Array.from({ length: n }, (_, i) => ({ id: 1_000 + i, name: `Show ${i}`, first_air_date: "2025-01-01", poster_path: null, origin_country: ["KR"], original_language: "ko", genre_ids: [18], ...extra })),
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("discover", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });
  // The rows are shared by everyone; each test starts from an empty cache, and
  // none of these made-up rows is left for a server on the same database.
  beforeEach(async () => {
    await getDb().delete(discoverRows);
  });
  after(async () => {
    await getDb().delete(discoverRows);
  });

  test("signed out, discover is closed", async () => {
    assert.equal((await get("/api/discover")).status, 401);
  });

  test("every row comes back named, with what TMDB listed", async (t) => {
    tmdbReplies(t, (path) => ({
      body: path.startsWith("/trending/") ? { ...page(2, { media_type: "tv" }), results: [...page(2, { media_type: "tv" }).results, { media_type: "person", id: 9, name: "An Actor" }] } : page(3),
    }));
    const rows = (await (await get("/api/discover", me.cookie)).json()) as DiscoverRow[];
    assert.deepEqual(rows.map((r) => r.key), ["airing-kdrama", "airing-anime", "airing-cdrama", "trending-tv", "trending-movie", "theatres"]);
    assert.equal(rows[0]!.title, "K-dramas airing this week");
    assert.equal(rows[0]!.items[0]!.kind, "tv", "a discover list has no media_type; the row says what it holds");
    assert.equal(rows[3]!.items.length, 2, "people are dropped from trending");
  });

  test("the airing rows ask for this week, recent shows, and nothing for children", async (t) => {
    const calls = tmdbReplies(t, () => ({ body: page(1) }));
    await get("/api/discover?rows=airing-anime", me.cookie);
    const q = calls[0]!.url.searchParams;
    assert.equal(calls[0]!.url.pathname, "/3/discover/tv");
    assert.equal(q.get("with_genres"), "16");
    assert.equal(q.get("without_genres"), "10762");
    assert.ok(q.get("first_air_date.gte")! < q.get("air_date.gte")!);
    assert.ok(q.get("air_date.gte")! < q.get("air_date.lte")!);
  });

  test("a row is fetched once and then served to everyone from the cache", async (t) => {
    const calls = tmdbReplies(t, () => ({ body: page(4) }));
    const other = await signedIn();
    await get("/api/discover?rows=trending-tv", me.cookie);
    const again = (await (await get("/api/discover?rows=trending-tv", other.cookie)).json()) as DiscoverRow[];
    assert.equal(again[0]!.items.length, 4);
    assert.equal(calls.length, 1);
  });

  test("a stale row is served at once and refreshed behind the response, once", async (t) => {
    tmdbReplies(t, () => ({ body: page(1) }));
    await get("/api/discover?rows=trending-movie", me.cookie);
    await getDb().update(discoverRows).set({ fetchedAt: sql`now() - interval '7 hours'` });
    t.mock.restoreAll();
    const calls = tmdbReplies(t, () => ({ body: page(5) }));
    const stale = (await (await get("/api/discover?rows=trending-movie", me.cookie)).json()) as DiscoverRow[];
    assert.equal(stale[0]!.items.length, 1, "the cached copy, not a wait");
    await Promise.all([get("/api/discover?rows=trending-movie", me.cookie), get("/api/discover?rows=trending-movie", me.cookie)]);
    await settle();
    assert.equal(calls.length, 1);
    const fresh = (await (await get("/api/discover?rows=trending-movie", me.cookie)).json()) as DiscoverRow[];
    assert.equal(fresh[0]!.items.length, 5);
  });

  test("a row TMDB cannot give is left out; the others still come", async (t) => {
    tmdbReplies(t, (path) => (path.includes("now_playing") ? "unreachable" : { body: page(2) }));
    const res = await get("/api/discover", me.cookie);
    assert.equal(res.status, 200);
    const rows = (await res.json()) as DiscoverRow[];
    assert.equal(rows.length, 5);
    assert.ok(!rows.some((r) => r.key === "theatres"));
  });

  test("home asks for two rows; unknown rows are refused", async (t) => {
    tmdbReplies(t, () => ({ body: page(1) }));
    const rows = (await (await get("/api/discover?rows=airing-kdrama,airing-anime", me.cookie)).json()) as DiscoverRow[];
    assert.deepEqual(rows.map((r) => r.key), ["airing-kdrama", "airing-anime"]);
    assert.equal((await get("/api/discover?rows=airing-kdrama,nonsense", me.cookie)).status, 400);
  });

  test("daily rows are cached per day", async (t) => {
    tmdbReplies(t, () => ({ body: page(1) }));
    await get("/api/discover?rows=airing-kdrama,trending-tv", me.cookie);
    const keys = (await getDb().select({ key: discoverRows.key }).from(discoverRows)).map((r) => r.key).sort();
    assert.match(keys[0]!, /^v2:airing-kdrama:\d{4}-\d{2}-\d{2}$/);
    assert.equal(keys[1], "v2:trending-tv");
  });

  test("an item carries what a catalogue shows: when, the score, genres, overview and backdrop", async (t) => {
    tmdbReplies(t, () => ({
      body: page(2, { first_air_date: "2026-03-14", vote_average: 8.46, vote_count: 312, genre_ids: [18, 10749], overview: "Two rivals.", backdrop_path: "/b.jpg" }),
    }));
    const [row] = (await (await get("/api/discover?rows=trending-tv", me.cookie)).json()) as DiscoverRow[];
    const item = row!.items[0]!;
    assert.equal(item.firstAired, "2026-03-14");
    assert.equal(item.score, 8.5, "to one decimal");
    assert.equal(item.votes, 312);
    assert.deepEqual(item.genreIds, [18, 10749]);
    assert.equal(item.overview, "Two rivals.");
    assert.equal(item.backdropPath, "/b.jpg");
  });

  test("no votes is no score, not a score of nought", async (t) => {
    tmdbReplies(t, () => ({ body: page(1, { vote_average: 0, vote_count: 0 }) }));
    const [row] = (await (await get("/api/discover?rows=trending-tv", me.cookie)).json()) as DiscoverRow[];
    assert.equal(row!.items[0]!.score, null);
  });
});

describe("for you", needsDb, () => {
  before(migrate);

  /** TMDB for a library of shows: each show's details, and `recommend` as each one's recommendations. */
  function catalogue(t: TestContext, recommend: (id: number) => number[] | "unreachable") {
    return tmdbReplies(t, (path) => {
      const recs = path.match(/^\/tv\/(\d+)\/recommendations$/);
      if (recs !== null) {
        const ids = recommend(Number(recs[1]));
        if (ids === "unreachable") return { status: 500 };
        return { body: { page: 1, total_pages: 1, results: ids.map((id) => ({ id, name: `Rec ${id}`, poster_path: null, original_language: "ko" })) } };
      }
      const show = path.match(/^\/tv\/(\d+)$/);
      return { body: tvBody(Number(show?.[1] ?? 0)) };
    });
  }
  const put = (p: Person, id: number, status: string) => send("PUT", `/api/library/tv/${id}`, { cookie: p.cookie, body: { status } });
  const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

  test("a row for each title most recently watched or finished, leaving out what the library has and what an earlier row showed", async (t) => {
    const p = await signedIn();
    const [a, b, planned] = [freshId(), freshId(), freshId()];
    catalogue(t, (id) => (id === a ? [planned, ...range(10, 6)] : range(14, 6)));
    await put(p, planned, "planned");
    await put(p, a, "completed");
    await put(p, b, "watching");

    const rows = (await (await get("/api/discover/for-you", p.cookie)).json()) as ForYouRow[];
    assert.deepEqual(rows.map((r) => [r.because.externalId, r.because.watching]), [[b, true], [a, false]], "newest first, and whether it is still on the go");
    const [first, second] = rows.map((r) => r.items.map((i) => i.externalId));
    assert.deepEqual(first, range(14, 6));
    assert.deepEqual(second, [10, 11, 12, 13], "no planned title, and nothing the first row showed");
  });

  test("a title TMDB cannot answer for, or with too little left, is no row; planned titles are not seeds", async (t) => {
    const p = await signedIn();
    const [down, thin, planned] = [freshId(), freshId(), freshId()];
    catalogue(t, (id) => (id === down ? "unreachable" : id === thin ? range(30, 3) : range(40, 9)));
    await put(p, planned, "planned");
    await put(p, thin, "completed");
    await put(p, down, "watching");
    assert.deepEqual(await (await get("/api/discover/for-you", p.cookie)).json(), []);
  });
});
