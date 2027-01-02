import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.ts";
import { handleProblem, parseReviewSlug, reviewSlug, suggestHandle } from "../src/people/shared.ts";
import type { PublicProfile, PublicReview } from "../src/public/shared.ts";
import { get, migrate, needsDb, ORIGIN, send, signedIn, type Person } from "./helpers.ts";
import { freshId, season, tmdbReplies, tvBody } from "./tmdb.ts";

test("slugs read well and resolve by their end", () => {
  assert.equal(reviewSlug("Crash Landing on You", "tv", 94796, null), "crash-landing-on-you-tv94796");
  assert.equal(reviewSlug("Frieren: Beyond Journey's End", "tv", 209867, 2), "frieren-beyond-journey-s-end-tv209867-s2");
  assert.equal(reviewSlug("기생충", "movie", 496243, null), "movie496243");
  assert.deepEqual(parseReviewSlug("crash-landing-on-you-tv94796"), { kind: "tv", externalId: 94796, season: null });
  assert.deepEqual(parseReviewSlug("an-old-name-tv209867-s2"), { kind: "tv", externalId: 209867, season: 2 });
  assert.deepEqual(parseReviewSlug("movie496243"), { kind: "movie", externalId: 496243, season: null });
  for (const bad of ["", "nothing", "tv", "x-tvabc", "x-book12"]) assert.equal(parseReviewSlug(bad), null, bad);
});

test("handles are lowercase words that start with a letter, and not the app's", () => {
  for (const ok of ["nandan", "n_patel", "abc", "a".repeat(30)]) assert.equal(handleProblem(ok), null, ok);
  for (const bad of ["ab", "1nandan", "Nandan", "nan dan", "nan-dan", "a".repeat(31), "settings", "api", "admin"]) assert.notEqual(handleProblem(bad), null, bad);
  assert.equal(suggestHandle("Nandan Patel"), "nandan");
  assert.equal(suggestHandle("Zoë"), "zoe");
  assert.equal(handleProblem(suggestHandle("李")), null);
});

describe("public reviews", needsDb, () => {
  before(migrate);

  /** A person with a handle and a name, and a published review of a fresh two-season show. */
  async function published(t: TestContext, verdict = "Worth it.") {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id, { seasons: [...tvBody(id).seasons, season(2, 8)] }) }));
    const who = await signedIn();
    const handle = `h${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
    await send("PATCH", "/api/profile", { cookie: who.cookie, body: { handle, publicName: "A Reviewer" } });
    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { rating: 8.5, verdict } });
    await send("PUT", `/api/reviews/tv/${id}/review/body`, { cookie: who.cookie, body: { blocks: [{ id: 1, type: "paragraph", text: [{ text: "Opening words." }] }], revision: 0 } });
    assert.equal((await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { visibility: "public" } })).status, 200);
    return { who, handle, id, slug: reviewSlug("Test Drama", "tv", id, null) };
  }

  test("a handle is chosen once per person, case-insensitively unique", async () => {
    const a = await signedIn();
    const b = await signedIn();
    const handle = `u${crypto.randomUUID().replaceAll("-", "").slice(0, 10)}`;
    assert.equal((await send("PATCH", "/api/profile", { cookie: a.cookie, body: { handle: handle.toUpperCase(), publicName: "Ada" } })).status, 200);
    const me = (await (await get("/api/auth/me", a.cookie)).json()) as { handle: string; publicName: string };
    assert.deepEqual([me.handle, me.publicName], [handle, "Ada"]);
    assert.equal((await send("PATCH", "/api/profile", { cookie: b.cookie, body: { handle } })).status, 409);
    assert.equal((await send("PATCH", "/api/profile", { cookie: b.cookie, body: { handle: "settings" } })).status, 422);
    assert.equal((await send("PATCH", "/api/profile", { cookie: b.cookie, body: { publicName: "" } })).status, 400);
    assert.equal((await send("PATCH", "/api/profile", { cookie: a.cookie, body: { handle } })).status, 200, "keeping your own handle is fine");
  });

  test("publishing needs a handle and a name first", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id) }));
    const who = await signedIn();
    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { verdict: "x" } });
    const res = await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { visibility: "public" } });
    assert.equal(res.status, 422);
    assert.match(((await res.json()) as { error: string }).error, /handle/);
  });

  test("a published review is readable signed out; private ones are not there at all", async (t) => {
    const { who, handle, id, slug } = await published(t);
    const review = (await (await get(`/api/public/people/${handle}/reviews/${slug}`)).json()) as PublicReview;
    assert.deepEqual([review.author, review.rating, review.verdict, review.title.name], [{ handle, name: "A Reviewer" }, 8.5, "Worth it.", "Test Drama"]);
    assert.doesNotMatch(JSON.stringify(review), /example\.test|Test Person|google/i, "no email, Google name or account details");

    // A season review by the same person, still private.
    await send("PATCH", `/api/reviews/tv/${id}/review?season=2`, { cookie: who.cookie, body: { verdict: "secret" } });
    assert.equal((await get(`/api/public/people/${handle}/reviews/test-drama-tv${id}-s2`)).status, 404);
    const profile = (await (await get(`/api/public/people/${handle}`)).json()) as PublicProfile;
    assert.deepEqual(profile.reviews.map((r) => r.verdict), ["Worth it."]);

    assert.equal((await get(`/api/public/people/${handle}/reviews/renamed-since-tv${id}`)).status, 200, "the readable part of a slug may change");
    assert.equal((await get(`/api/public/people/nobody_here/reviews/${slug}`)).status, 404);
    assert.equal((await get(`/api/public/people/${handle}/reviews/garbage`)).status, 404);
  });

  test("unpublishing takes it down at once", async (t) => {
    const { who, handle, id, slug } = await published(t);
    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { visibility: "private" } });
    assert.equal((await get(`/api/public/people/${handle}/reviews/${slug}`)).status, 404);
    assert.deepEqual(((await (await get(`/api/public/people/${handle}`)).json()) as PublicProfile).reviews, []);
  });

  test("a published review's pictures are public; a private review's are not", async (t) => {
    const { who, id } = await published(t);
    const form = new FormData();
    const jpeg = new Uint8Array(100);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
    form.set("display", new Blob([jpeg]), "d.jpg");
    form.set("thumb", new Blob([jpeg]), "t.jpg");
    form.set("width", "10");
    form.set("height", "10");
    const { id: imageId } = (await (await createApp().request("/api/images", { method: "POST", body: form, headers: { cookie: who.cookie, origin: ORIGIN } })).json()) as { id: string };
    assert.equal((await get(`/api/images/${imageId}`)).status, 404, "unused, so private");

    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { header: { imageId } } });
    assert.equal((await get(`/api/images/${imageId}`)).status, 200, "the cover of a public review");
    await send("PATCH", `/api/reviews/tv/${id}/review`, { cookie: who.cookie, body: { visibility: "private" } });
    assert.equal((await get(`/api/images/${imageId}`)).status, 404);
    assert.equal((await get(`/api/images/${imageId}`, who.cookie)).status, 200, "its owner still sees it");
  });

  test("link previews carry the review, escaped, and nothing for what is not public", async (t) => {
    const root = mkdtempSync(join(tmpdir(), "medialogue-web-"));
    writeFileSync(join(root, "index.html"), '<!doctype html><html><head><meta name="description" content="x" /><title>medialogue</title></head><body></body></html>');
    const app = createApp({ staticRoot: root });
    const { handle, slug } = await published(t, `"><script>alert(1)</script>`);

    const html = await (await app.request(`/@${handle}/${slug}`)).text();
    assert.match(html, /<meta property="og:title" content="A Reviewer on Test Drama" \/>/);
    assert.match(html, /og:description" content="★ 8.5\/10 &quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/);
    assert.match(html, /og:image" content="https:\/\/image\.tmdb\.org\/t\/p\/w500\/poster\.jpg"/);
    assert.doesNotMatch(html, /<script>alert/);

    const profile = await (await app.request(`/@${handle}`)).text();
    assert.match(profile, /og:title" content="A Reviewer \(@h[0-9a-f]+\) on medialogue"/);

    const missing = await (await app.request(`/@${handle}/hidden-tv1`)).text();
    assert.doesNotMatch(missing, /og:/, "nothing about a review that is not public");
    assert.match(missing, /<title>medialogue<\/title>/);
  });

  test("deleting the account takes the public pages with it", async (t) => {
    const { who, handle, slug } = await published(t);
    await send("DELETE", "/api/auth/account", { cookie: who.cookie, body: { confirm: "delete my account" } });
    assert.equal((await get(`/api/public/people/${handle}`)).status, 404);
    assert.equal((await get(`/api/public/people/${handle}/reviews/${slug}`)).status, 404);
  });
});
