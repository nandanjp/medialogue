import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { finishOn, isValidProgress, nextEpisode, totalEpisodes, watchedEpisodes, type LibraryEntry } from "../src/library/shared.ts";
import { get, migrate, needsDb, send, signedIn, type Person } from "./helpers.ts";
import { freshId, movieBody, season, tmdbReplies, tvBody } from "./tmdb.ts";

const S = [
  { number: 0, episodeCount: 6 },
  { number: 2, episodeCount: 8 },
  { number: 1, episodeCount: 16 },
];

test("progress counts regular seasons only, in order", () => {
  assert.equal(totalEpisodes(S), 24);
  assert.equal(watchedEpisodes(S, null), 0);
  assert.equal(watchedEpisodes(S, { season: 1, episode: 5 }), 5);
  assert.equal(watchedEpisodes(S, { season: 2, episode: 3 }), 19);
});

test("the next episode crosses into the next season and stops at the end", () => {
  assert.deepEqual(nextEpisode(S, null), { season: 1, episode: 1 });
  assert.deepEqual(nextEpisode(S, { season: 1, episode: 5 }), { season: 1, episode: 6 });
  assert.deepEqual(nextEpisode(S, { season: 1, episode: 16 }), { season: 2, episode: 1 });
  assert.equal(nextEpisode(S, { season: 2, episode: 8 }), null);
});

test("specials and positions past a season's end are not progress", () => {
  assert.equal(isValidProgress(S, { season: 0, episode: 1 }), false);
  assert.equal(isValidProgress(S, { season: 1, episode: 17 }), false);
  assert.equal(isValidProgress(S, { season: 3, episode: 1 }), false);
  assert.equal(isValidProgress(S, { season: 2, episode: 8 }), true);
});

test("a finish day keeps its day across timezones, and is never before the start that day", (t) => {
  const zone = process.env.TZ;
  t.after(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  for (const tz of ["Pacific/Honolulu", "America/New_York", "UTC", "Asia/Seoul"]) {
    process.env.TZ = tz;
    assert.equal(finishOn("2023-05-07", null), "2023-05-07T12:00:00.000Z", tz);
    assert.equal(finishOn("2023-05-07", new Date(2023, 4, 1, 20).toISOString()), "2023-05-07T12:00:00.000Z", tz);
  }
  process.env.TZ = "Asia/Seoul";
  const late = new Date(2023, 4, 7, 23).toISOString();
  assert.equal(finishOn("2023-05-07", late), late);
  // Noon UTC is already the 8th in Auckland.
  process.env.TZ = "Pacific/Auckland";
  assert.equal(finishOn("2023-05-07", null), new Date(2023, 4, 7, 12).toISOString());
});

describe("library", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });

  /** A two-season show (16 + 8 episodes) at a fresh id. */
  function show(t: TestContext, overrides: Record<string, unknown> = {}) {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id, { number_of_seasons: 2, number_of_episodes: 24, seasons: [...tvBody(id).seasons, season(2, 8)], ...overrides }) }));
    return id;
  }

  const put = (who: Person, path: string, body: unknown) => send("PUT", `/api/library/${path}`, { cookie: who.cookie, body });
  const json = async (res: Response) => (await res.json()) as LibraryEntry;

  test("signed out, the library is closed; a write from another site is refused", async (t) => {
    const id = show(t);
    assert.equal((await get("/api/library")).status, 401);
    assert.equal((await send("PUT", `/api/library/tv/${id}`, { cookie: me.cookie, body: { status: "planned" }, origin: "https://evil.example" })).status, 403);
  });

  test("one person's library is invisible and untouchable to another", async (t) => {
    const id = show(t);
    const a = await signedIn();
    const b = await signedIn();
    assert.equal((await put(a, `tv/${id}`, { status: "watching", progress: { season: 1, episode: 3 } })).status, 200);

    assert.deepEqual(await (await get("/api/library", b.cookie)).json(), []);
    assert.deepEqual(await (await get(`/api/library/tv/${id}`, b.cookie)).json(), { entry: null });
    assert.equal((await send("DELETE", `/api/library/tv/${id}`, { cookie: b.cookie })).status, 404);

    // B adding the same title makes B's own entry and leaves A's alone.
    await put(b, `tv/${id}`, { status: "planned" });
    await send("POST", `/api/library/tv/${id}/next`, { cookie: b.cookie });
    const mine = ((await (await get(`/api/library/tv/${id}`, a.cookie)).json()) as { entry: LibraryEntry }).entry;
    assert.equal(mine.status, "watching");
    assert.deepEqual(mine.progress, { season: 1, episode: 3 });
    assert.equal(((await (await get("/api/library", a.cookie)).json()) as LibraryEntry[]).length, 1);
  });

  test("statuses keep their dates: started once, finished on completing, forgotten on planning", async (t) => {
    const id = show(t);
    const planned = await json(await put(me, `tv/${id}`, { status: "planned" }));
    assert.equal(planned.startedAt, null);
    assert.equal(planned.title.name, "Test Drama");

    const watching = await json(await put(me, `tv/${id}`, { status: "watching" }));
    assert.ok(watching.startedAt !== null);
    assert.equal(watching.finishedAt, null);

    const done = await json(await put(me, `tv/${id}`, { status: "completed" }));
    assert.equal(done.startedAt, watching.startedAt, "started once");
    assert.ok(done.finishedAt !== null);
    assert.deepEqual(done.progress, { season: 2, episode: 8 }, "completing a show means every episode");
    assert.equal(done.watchedEpisodes, 24);
    assert.equal(done.totalEpisodes, 24, "specials are not counted");
    assert.equal(done.next, null, "nothing is next after the last episode");

    const again = await json(await put(me, `tv/${id}`, { status: "completed" }));
    assert.equal(again.finishedAt, done.finishedAt, "re-saying completed keeps the date");

    const rewatch = await json(await put(me, `tv/${id}`, { status: "watching" }));
    assert.equal(rewatch.status, "watching", "a rewatch does not complete itself again");
    assert.equal(rewatch.finishedAt, null);
    assert.equal(rewatch.progress, null, "a rewatch starts from the beginning");
    assert.deepEqual(rewatch.next, { season: 1, episode: 1 }, "next is the first episode");

    const back = await json(await put(me, `tv/${id}`, { status: "planned" }));
    assert.deepEqual([back.startedAt, back.finishedAt, back.progress], [null, null, null]);
  });

  test("a completed title's finish can be given, and a start after it is dropped", async (t) => {
    const id = show(t);
    const past = "2023-05-07T12:00:00.000Z";
    const added = await json(await put(me, `tv/${id}`, { status: "completed", finishedAt: past }));
    assert.deepEqual([added.startedAt, added.finishedAt], [null, past]);
    assert.deepEqual(added.progress, { season: 2, episode: 8 });

    const again = await json(await put(me, `tv/${id}`, { status: "completed" }));
    assert.deepEqual([again.startedAt, again.finishedAt], [null, past], "re-saying completed keeps both");

    // A start before the finish stays.
    t.mock.restoreAll();
    const other = show(t);
    const begun = await json(await put(me, `tv/${other}`, { status: "watching" }));
    const now = new Date().toISOString();
    const done = await json(await put(me, `tv/${other}`, { status: "completed", finishedAt: now }));
    assert.deepEqual([done.startedAt, done.finishedAt], [begun.startedAt, now]);
  });

  test("a finish later today is now; one in the future, or on a title not completed, is refused", async (t) => {
    const id = show(t);
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    const today = await json(await put(me, `tv/${id}`, { status: "completed", finishedAt: hours(3) }));
    assert.ok(new Date(today.finishedAt!) <= new Date());
    assert.equal((await put(me, `tv/${id}`, { status: "completed", finishedAt: hours(48) })).status, 422);
    assert.equal((await put(me, `tv/${id}`, { status: "watching", finishedAt: hours(-48) })).status, 422);
    assert.equal((await put(me, `tv/${id}`, { status: "completed", finishedAt: "2023-05-07" })).status, 400, "a day alone names no instant");
  });

  test("giving a finish changes only your own entry", async (t) => {
    const id = show(t);
    const a = await signedIn();
    const b = await signedIn();
    const theirs = await json(await put(a, `tv/${id}`, { status: "completed" }));
    await put(b, `tv/${id}`, { status: "completed", finishedAt: "2023-05-07T12:00:00.000Z" });
    const after = ((await (await get(`/api/library/tv/${id}`, a.cookie)).json()) as { entry: LibraryEntry }).entry;
    assert.equal(after.finishedAt, theirs.finishedAt);
  });

  test("watched next starts a show, crosses seasons, and completes it at the end", async (t) => {
    const id = show(t);
    const first = await json(await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie }));
    assert.equal(first.status, "watching");
    assert.deepEqual(first.progress, { season: 1, episode: 1 });

    await put(me, `tv/${id}`, { status: "watching", progress: { season: 1, episode: 16 } });
    const crossed = await json(await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie }));
    assert.deepEqual(crossed.progress, { season: 2, episode: 1 });
    assert.equal(crossed.watchedEpisodes, 17);

    await put(me, `tv/${id}`, { status: "watching", progress: { season: 2, episode: 7 } });
    const finished = await json(await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie }));
    assert.equal(finished.status, "completed");
    assert.ok(finished.finishedAt !== null);

    const past = await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie });
    assert.equal(past.status, 422);
  });

  test("a show still airing stays in Watching when caught up", async (t) => {
    const id = show(t, { in_production: true, status: "Returning Series" });
    await put(me, `tv/${id}`, { status: "watching", progress: { season: 2, episode: 7 } });
    const caughtUp = await json(await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie }));
    assert.equal(caughtUp.status, "watching");
    const more = await send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie });
    assert.equal(more.status, 422);
    assert.match(((await more.json()) as { error: string }).error, /caught up/);
  });

  test("rapid presses of watched next each count", async (t) => {
    const id = show(t);
    await put(me, `tv/${id}`, { status: "watching", progress: { season: 1, episode: 1 } });
    const presses = await Promise.all(Array.from({ length: 5 }, () => send("POST", `/api/library/tv/${id}/next`, { cookie: me.cookie })));
    assert.deepEqual(presses.map((r) => r.status), [200, 200, 200, 200, 200]);
    const entry = ((await (await get(`/api/library/tv/${id}`, me.cookie)).json()) as { entry: LibraryEntry }).entry;
    assert.deepEqual(entry.progress, { season: 1, episode: 6 });
  });

  test("a first add from two tabs at once makes one entry", async (t) => {
    const id = show(t);
    const who = await signedIn();
    const results = await Promise.all([put(who, `tv/${id}`, { status: "planned" }), put(who, `tv/${id}`, { status: "watching" })]);
    assert.deepEqual(results.map((r) => r.status), [200, 200]);
    assert.equal(((await (await get("/api/library", who.cookie)).json()) as LibraryEntry[]).length, 1);
  });

  test("progress outside the show, or on a film, is refused", async (t) => {
    const id = show(t);
    for (const progress of [{ season: 1, episode: 17 }, { season: 3, episode: 1 }]) {
      assert.equal((await put(me, `tv/${id}`, { status: "watching", progress })).status, 422);
    }
    // Specials and episode zero never reach the rules: the request shape refuses them.
    assert.equal((await put(me, `tv/${id}`, { status: "watching", progress: { season: 0, episode: 1 } })).status, 400);
    assert.equal((await put(me, `tv/${id}`, { status: "watching", progress: { season: 1, episode: 0 } })).status, 400);
    assert.equal((await put(me, `tv/${id}`, { status: "binged" })).status, 400);

    t.mock.restoreAll();
    const film = freshId();
    tmdbReplies(t, () => ({ body: movieBody(film) }));
    assert.equal((await put(me, `movie/${film}`, { status: "watching", progress: { season: 1, episode: 1 } })).status, 422);
    assert.equal((await send("POST", `/api/library/movie/${film}/next`, { cookie: me.cookie })).status, 422);
    const watched = await json(await put(me, `movie/${film}`, { status: "completed" }));
    assert.deepEqual([watched.progress, watched.totalEpisodes], [null, 0]);
  });

  test("the list filters by status, most recently touched first", async (t) => {
    const who = await signedIn();
    const [x, y, z] = [freshId(), freshId(), freshId()];
    tmdbReplies(t, (path) => ({ body: tvBody(Number(path.split("/")[2])) }));
    await put(who, `tv/${x}`, { status: "watching" });
    await put(who, `tv/${y}`, { status: "planned" });
    await put(who, `tv/${z}`, { status: "watching" });

    const watching = (await (await get("/api/library?status=watching", who.cookie)).json()) as LibraryEntry[];
    assert.deepEqual(watching.map((e) => e.title.externalId), [z, x]);
    assert.equal(((await (await get("/api/library", who.cookie)).json()) as LibraryEntry[]).length, 3);
    assert.equal((await get("/api/library?status=binged", who.cookie)).status, 400);
  });

  test("an entry carries its genres and its owner's own review of the whole title, nobody else's", async (t) => {
    const id = show(t, { episode_run_time: [60] });
    const a = await signedIn();
    const b = await signedIn();
    const review = (who: Person, query: string, body: unknown) => send("PATCH", `/api/reviews/tv/${id}/review${query}`, { cookie: who.cookie, body });
    await put(a, `tv/${id}`, { status: "completed" });
    await put(b, `tv/${id}`, { status: "completed" });

    const entryOf = async (who: Person) => ((await (await get("/api/library", who.cookie)).json()) as LibraryEntry[])[0]!;
    let mine = await entryOf(a);
    assert.deepEqual([mine.title.genres, mine.title.runtimeMinutes, mine.review], [["Drama"], 60, null]);

    // B's review, and A's of one season, are not A's review of the show.
    assert.equal((await review(b, "", { rating: 5 })).status, 200);
    assert.equal((await review(a, "?season=1", { rating: 2 })).status, 200);
    assert.equal((await entryOf(a)).review, null);

    assert.equal((await review(a, "", { rating: 4.5 })).status, 200);
    mine = await entryOf(a);
    assert.deepEqual(mine.review, { rating: 4.5 });
    assert.deepEqual((await entryOf(b)).review, { rating: 5 });
  });

  test("removing takes the title out of this library only", async (t) => {
    const id = show(t);
    await put(me, `tv/${id}`, { status: "planned" });
    assert.equal((await send("DELETE", `/api/library/tv/${id}`, { cookie: me.cookie })).status, 204);
    assert.deepEqual(await (await get(`/api/library/tv/${id}`, me.cookie)).json(), { entry: null });
    assert.equal((await send("DELETE", `/api/library/tv/${id}`, { cookie: me.cookie })).status, 404);
  });

  test("adding a title TMDB does not know is a 404", async (t) => {
    tmdbReplies(t, () => ({ status: 404, body: {} }));
    assert.equal((await put(me, `tv/${freshId()}`, { status: "planned" })).status, 404);
  });
});
