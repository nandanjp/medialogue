import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { reviews } from "../src/db/schema.ts";
import type { CommunityPage, CommunityReview } from "../src/public/shared.ts";
import { get, migrate, needsDb, send, signedIn, type Person } from "./helpers.ts";
import { freshId, season, tmdbReplies, tvBody } from "./tmdb.ts";

describe("reviews from other people", needsDb, () => {
  before(migrate);

  async function author(name: string): Promise<Person & { handle: string }> {
    const who = await signedIn();
    const handle = `c${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
    await send("PATCH", "/api/profile", { cookie: who.cookie, body: { handle, publicName: name } });
    return { ...who, handle };
  }

  /** Writes a review with a verdict and, unless told otherwise, publishes it. */
  async function review(who: Person, id: number, verdict: string, { publish = true, season }: { publish?: boolean; season?: number } = {}) {
    const q = season === undefined ? "" : `?season=${season}`;
    await send("PATCH", `/api/reviews/tv/${id}/review${q}`, { cookie: who.cookie, body: { verdict, rating: 4 } });
    if (publish) await send("PATCH", `/api/reviews/tv/${id}/review${q}`, { cookie: who.cookie, body: { visibility: "public" } });
  }

  const show = (t: TestContext) => {
    tmdbReplies(t, (path) => {
      const id = Number(path.split("/")[2]);
      return { body: tvBody(id, { seasons: [...tvBody(id).seasons, season(2, 8)] }) };
    });
  };

  test("the feed is readable signed out, newest first, and holds only published reviews", async (t) => {
    show(t);
    const ada = await author("Ada");
    const [a, b] = [freshId(), freshId()];
    await review(ada, a, "older");
    await review(ada, b, "private one", { publish: false });
    await review(ada, b, "newer", { season: 2 });

    const res = await get("/api/public/reviews");
    assert.equal(res.status, 200);
    const page = (await res.json()) as CommunityPage;
    const mine = page.reviews.filter((r) => r.author.handle === ada.handle);
    assert.deepEqual(mine.map((r) => r.verdict), ["newer", "older"]);
    assert.equal(mine[0]!.seasonName, "Season 2");
    assert.ok(!page.reviews.some((r) => r.verdict === "private one"));
    assert.doesNotMatch(JSON.stringify(page), /example\.test/, "no email in the feed");
  });

  test("the feed can hold one kind of title: K-dramas, or anime", async (t) => {
    // A Korean drama, and a Japanese animated series (TMDB's Animation genre is 16).
    const [drama, anime] = [freshId(), freshId()];
    tmdbReplies(t, (path) => {
      const id = Number(path.split("/")[2]);
      return { body: id === anime ? tvBody(id, { origin_country: ["JP"], original_language: "ja", genres: [{ id: 16, name: "Animation" }] }) : tvBody(id) };
    });
    const ada = await author("Ada");
    await review(ada, drama, "a drama");
    await review(ada, anime, "an anime");

    const mine = async (kind: string) =>
      (((await (await get(`/api/public/reviews?kind=${kind}`)).json()) as CommunityPage).reviews.filter((r) => r.author.handle === ada.handle)).map((r) => r.verdict);
    assert.deepEqual(await mine("kdrama"), ["a drama"]);
    assert.deepEqual(await mine("anime"), ["an anime"]);
    assert.deepEqual(await mine("film"), []);
    assert.equal((await get("/api/public/reviews?kind=sitcom")).status, 400);
  });

  test("pages continue where the last one ended, without repeats", async (t) => {
    show(t);
    const many = await author("Prolific");
    const ids = Array.from({ length: 22 }, () => freshId());
    for (const [i, id] of ids.entries()) await review(many, id, `review ${i}`);

    // Other test files publish into the same feed at the same time, so this walks
    // pages until all of this author's are seen, and checks those.
    const all: CommunityPage["reviews"] = [];
    let next: string | null = null;
    for (let pages = 0; pages < 10; pages += 1) {
      const res = await get(`/api/public/reviews${next === null ? "" : `?after=${encodeURIComponent(next)}`}`);
      const page = (await res.json()) as CommunityPage;
      assert.ok(page.reviews.length <= 20);
      all.push(...page.reviews);
      next = page.next;
      if (next === null || all.filter((r) => r.author.handle === many.handle).length >= 22) break;
    }
    const keys = all.map((r) => `${r.author.handle}:${r.title.externalId}:${r.season}`);
    assert.equal(new Set(keys).size, keys.length, "no review appears on two pages");
    assert.deepEqual(
      all.filter((r) => r.author.handle === many.handle).map((r) => r.verdict),
      Array.from({ length: 22 }, (_, i) => `review ${21 - i}`),
    );
    assert.equal((await get("/api/public/reviews?after=yesterday")).status, 400);
    assert.equal((await get(`/api/public/reviews?after=nonsense_${crypto.randomUUID()}`)).status, 400);
  });

  test("reviews published in the same instant are neither skipped nor repeated across pages", async (t) => {
    show(t);
    const tied = await author("Tied");
    for (let i = 0; i < 25; i += 1) await review(tied, freshId(), `tie ${i}`);
    // Far in the future, so these lead the feed whatever else is in it, and are
    // taken down again however the test ends: they would lead a local feed for good.
    await getDb().update(reviews).set({ publishedAt: sql`'2099-01-01T00:00:00Z'::timestamptz` }).where(eq(reviews.userId, tied.userId));
    try {
      const first = (await (await get("/api/public/reviews")).json()) as CommunityPage;
      const second = (await (await get(`/api/public/reviews?after=${encodeURIComponent(first.next!)}`)).json()) as CommunityPage;
      const verdicts = [...first.reviews, ...second.reviews].filter((r) => r.author.handle === tied.handle).map((r) => r.verdict);
      assert.equal(verdicts.length, 25);
      assert.equal(new Set(verdicts).size, 25);
    } finally {
      await getDb().update(reviews).set({ visibility: "private" }).where(eq(reviews.userId, tied.userId));
    }
  });

  test("a title lists everyone's published reviews of it, seasons included, and nothing else", async (t) => {
    show(t);
    const [ada, bo] = [await author("Ada"), await author("Bo")];
    const [id, other] = [freshId(), freshId()];
    await review(ada, id, "Ada on the show");
    await review(bo, id, "Bo on season 2", { season: 2 });
    await review(bo, id, "Bo keeps this private", { publish: false });
    await review(ada, other, "a different show");

    const list = (await (await get(`/api/public/titles/tv/${id}/reviews`)).json()) as CommunityReview[];
    assert.deepEqual(list.map((r) => [r.author.name, r.verdict]), [["Bo", "Bo on season 2"], ["Ada", "Ada on the show"]]);
    assert.deepEqual(await (await get(`/api/public/titles/tv/${freshId()}/reviews`)).json(), []);
    assert.equal((await get("/api/public/titles/book/1/reviews")).status, 404);
  });

  test("unpublishing takes a review out of the feed and the title's list at once", async (t) => {
    show(t);
    const ada = await author("Ada");
    const id = freshId();
    await review(ada, id, "here, then gone");
    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: ada.cookie, body: { visibility: "private" } });
    assert.deepEqual(await (await get(`/api/public/titles/tv/${id}/reviews`)).json(), []);
    const feed = (await (await get("/api/public/reviews")).json()) as CommunityPage;
    assert.ok(!feed.reviews.some((r) => r.verdict === "here, then gone"));
  });
});
