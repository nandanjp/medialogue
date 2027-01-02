import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { Block } from "../src/reviews/model.ts";
import type { Review, ReviewSummary } from "../src/reviews/shared.ts";
import { excerptOf } from "../src/reviews/store.ts";
import { get, migrate, needsDb, send, signedIn, type Person } from "./helpers.ts";
import { freshId, movieBody, season, tmdbReplies, tvBody } from "./tmdb.ts";

const p = (id: number, words: string): Block => ({ id, type: "paragraph", text: [{ text: words }] });

test("the excerpt is the opening words, and never what a spoiler hides", () => {
  const blocks: Block[] = [
    { id: 1, type: "heading", level: 2, text: [{ text: "Verdict" }] },
    p(2, "Slow to start, then wonderful."),
    { id: 3, type: "spoiler", text: [{ text: "About the ending" }], children: [p(4, "She survives.")] },
    p(5, "Watch it."),
  ];
  const excerpt = excerptOf(blocks);
  assert.equal(excerpt, "Verdict Slow to start, then wonderful. Watch it.");
  assert.doesNotMatch(excerpt, /survives|About the ending/);
  assert.ok(excerptOf([p(1, "word ".repeat(100))]).endsWith("…"));
});

describe("reviews", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });

  /** A two-season show at a fresh id. */
  function show(t: TestContext) {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id, { number_of_seasons: 2, seasons: [...tvBody(id).seasons, season(2, 8)] }) }));
    return id;
  }

  const body = (who: Person, path: string, blocks: Block[], revision: number) => send("PUT", `/api/reviews/${path}`, { cookie: who.cookie, body: { blocks, revision } });
  const details = (who: Person, path: string, d: unknown) => send("PATCH", `/api/reviews/${path}`, { cookie: who.cookie, body: d });
  const one = async (who: Person, path: string) => ((await (await get(`/api/reviews/${path}`, who.cookie)).json()) as { review: Review | null }).review;

  test("signed out, or from another site, reviews are closed", async (t) => {
    const id = show(t);
    assert.equal((await get("/api/reviews")).status, 401);
    assert.equal((await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: me.cookie, body: { verdict: "x" }, origin: "https://evil.example" })).status, 403);
  });

  test("one person's review is invisible and untouchable to another", async (t) => {
    const id = show(t);
    const a = await signedIn();
    const b = await signedIn();
    await details(a, `tv/${id}/review`, { rating: 4.5, verdict: "A's verdict" });
    await body(a, `tv/${id}/review/body`, [p(1, "A's words")], 0);

    assert.deepEqual(await (await get("/api/reviews", b.cookie)).json(), []);
    assert.deepEqual(await (await get(`/api/reviews/tv/${id}`, b.cookie)).json(), []);
    assert.equal(await one(b, `tv/${id}/review`), null);
    assert.equal((await send("DELETE", `/api/reviews/tv/${id}/review`, { cookie: b.cookie })).status, 404);

    // B writing about the same title makes B's own review; A's is unchanged.
    assert.equal((await body(b, `tv/${id}/review/body`, [p(1, "B's words")], 0)).status, 200);
    await details(b, `tv/${id}/review`, { rating: 1 });
    const mine = (await one(a, `tv/${id}/review`))!;
    assert.equal(mine.rating, 4.5);
    assert.equal(mine.excerpt, "A's words");
  });

  test("a review starts from whichever is saved first, and the body keeps its revision", async (t) => {
    const id = show(t);
    const first = (await (await details(me, `tv/${id}/review`, { rating: 3.5 })).json()) as Review;
    assert.deepEqual([first.rating, first.verdict, first.revision, first.blocks], [3.5, "", 0, []]);

    const saved = (await (await body(me, `tv/${id}/review/body`, [p(1, "First draft")], 0)).json()) as Review;
    assert.equal(saved.revision, 1);
    const again = (await (await body(me, `tv/${id}/review/body`, [p(1, "Second draft")], 1)).json()) as Review;
    assert.equal(again.revision, 2);
    assert.equal(again.rating, 3.5, "saving the body leaves the rating alone");
  });

  test("a save made on an older revision is refused with what is stored now", async (t) => {
    const id = show(t);
    await body(me, `tv/${id}/review/body`, [p(1, "Tab one")], 0);
    const stale = await body(me, `tv/${id}/review/body`, [p(1, "Tab two, written before tab one saved")], 0);
    assert.equal(stale.status, 409);
    const current = (await stale.json()) as Review;
    assert.equal(current.excerpt, "Tab one");
    assert.equal(current.revision, 1);
  });

  test("a whole-title review and season reviews are separate, and listed whole first", async (t) => {
    const id = show(t);
    await details(me, `tv/${id}/review?season=2`, { verdict: "Season two" });
    await details(me, `tv/${id}/review`, { verdict: "The show" });
    await details(me, `tv/${id}/review?season=1`, { verdict: "Season one" });
    const list = (await (await get(`/api/reviews/tv/${id}`, me.cookie)).json()) as ReviewSummary[];
    assert.deepEqual(list.map((r) => [r.season, r.verdict]), [[null, "The show"], [1, "Season one"], [2, "Season two"]]);
  });

  test("two first saves at once make one review", async (t) => {
    const id = show(t);
    const who = await signedIn();
    const results = await Promise.all([details(who, `tv/${id}/review`, { rating: 2 }), details(who, `tv/${id}/review`, { verdict: "Hm" })]);
    assert.deepEqual(results.map((r) => r.status), [200, 200]);
    assert.equal(((await (await get("/api/reviews", who.cookie)).json()) as ReviewSummary[]).length, 1);
  });

  test("seasons must exist, and a film has none", async (t) => {
    const id = show(t);
    assert.equal((await details(me, `tv/${id}/review?season=3`, { rating: 3 })).status, 422);
    assert.equal((await details(me, `tv/${id}/review?season=0`, { rating: 3 })).status, 404);
    t.mock.restoreAll();
    const film = freshId();
    tmdbReplies(t, () => ({ body: movieBody(film) }));
    assert.equal((await details(me, `movie/${film}/review?season=1`, { rating: 3 })).status, 422);
    assert.equal((await details(me, `movie/${film}/review`, { rating: 3 })).status, 200);
  });

  test("ratings are out of ten in halves; a verdict is one line", async (t) => {
    const id = show(t);
    for (const rating of [0, 0.7, 8.25, 10.5, -1]) assert.equal((await details(me, `tv/${id}/review`, { rating })).status, 400, `rating ${rating}`);
    for (const rating of [0.5, 8.5, 10]) assert.equal(((await (await details(me, `tv/${id}/review`, { rating })).json()) as Review).rating, rating);
    assert.equal((await details(me, `tv/${id}/review`, { verdict: "x".repeat(201) })).status, 400);
    assert.equal((await details(me, `tv/${id}/review`, {})).status, 400);
    const cleared = (await (await details(me, `tv/${id}/review`, { rating: null, verdict: "  Trimmed  " })).json()) as Review;
    assert.deepEqual([cleared.rating, cleared.verdict], [null, "Trimmed"]);
  });

  test("the body refuses scripts, insecure pictures and videos that cannot play", async (t) => {
    const id = show(t);
    const bad: Block[][] = [
      [{ id: 1, type: "paragraph", text: [{ text: "x", href: "javascript:alert(1)" }] }],
      [{ id: 1, type: "image", url: "http://example.com/a.jpg", caption: [], width: 1 }],
      [{ id: 1, type: "video", url: "https://example.com/not-a-video", caption: [] }],
      [{ id: 1, type: "bookmark", url: "javascript:alert(1)", title: "" }],
      [{ id: 1, type: "paragraph", text: [{ text: "x" }], extra: true } as unknown as Block],
    ];
    for (const blocks of bad) assert.equal((await body(me, `tv/${id}/review/body`, blocks, 0)).status, 400, JSON.stringify(blocks));

    const good: Block[] = [
      { id: 1, type: "spoiler", text: [{ text: "The twist" }], children: [p(2, "It was him."), { id: 3, type: "image", url: "https://example.com/still.jpg", caption: [], width: 0.6 }] },
      { id: 4, type: "video", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", caption: [] },
      { id: 5, type: "bookmark", url: "", title: "" },
      { id: 6, type: "paragraph", text: [{ text: "mail", href: "mailto:a@example.com" }] },
    ];
    assert.equal((await body(me, `tv/${id}/review/body`, good, 0)).status, 200);
  });

  test("an oversized review is refused before it is parsed", async (t) => {
    const id = show(t);
    const huge = Array.from({ length: 60 }, (_, i) => p(i + 1, "x".repeat(19_000)));
    assert.equal((await body(me, `tv/${id}/review/body`, huge, 0)).status, 413);
  });

  test("deleting removes this review only", async (t) => {
    const id = show(t);
    await details(me, `tv/${id}/review`, { rating: 4 });
    await details(me, `tv/${id}/review?season=1`, { rating: 3 });
    assert.equal((await send("DELETE", `/api/reviews/tv/${id}/review?season=1`, { cookie: me.cookie })).status, 204);
    const left = (await (await get(`/api/reviews/tv/${id}`, me.cookie)).json()) as ReviewSummary[];
    assert.deepEqual(left.map((r) => r.season), [null]);
  });
});
