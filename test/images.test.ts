import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { images } from "../src/db/schema.ts";
import type { Block } from "../src/reviews/model.ts";
import type { Review } from "../src/reviews/shared.ts";
import { get, migrate, needsDb, ORIGIN, send, signedIn, type Person } from "./helpers.ts";
import { freshId, tmdbReplies, tvBody } from "./tmdb.ts";
import { createApp } from "../src/app.ts";

/** Starts like a JPEG, which is all the server checks; it never decodes the bytes. */
const jpeg = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return new Blob([bytes], { type: "image/jpeg" });
};

function upload(who: Person | null, parts: { display?: Blob; thumb?: Blob; width?: string; height?: string } = {}, origin: string | null = ORIGIN) {
  const form = new FormData();
  form.set("display", parts.display ?? jpeg(2_000), "display.jpg");
  form.set("thumb", parts.thumb ?? jpeg(500), "thumb.jpg");
  form.set("width", parts.width ?? "1600");
  form.set("height", parts.height ?? "900");
  return createApp().request("/api/images", {
    method: "POST",
    body: form,
    headers: { ...(who === null ? {} : { cookie: who.cookie }), ...(origin === null ? {} : { origin }) },
  });
}

const uploaded = async (who: Person) => ((await (await upload(who)).json()) as { id: string }).id;
const picture = (id: number, imageId: string): Block => ({ id, type: "image", imageId, caption: [], width: 1 });
const rowOf = async (id: string) => (await getDb().select().from(images).where(eq(images.id, id)))[0];
const fileOf = (userId: string, id: string) => join(process.env.IMAGES_DIR!, userId, `${id}.jpg`);

describe("images", needsDb, () => {
  before(migrate);

  function show(t: TestContext) {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id) }));
    return id;
  }
  const saveBody = (who: Person, titleId: number, blocks: Block[], revision = 0) =>
    send("PUT", `/api/reviews/tv/${titleId}/review/body`, { cookie: who.cookie, body: { blocks, revision } });
  const setHeader = (who: Person, titleId: number, header: unknown) => send("PATCH", `/api/reviews/tv/${titleId}/review`, { cookie: who.cookie, body: { header } });

  test("uploading needs a session and this site", async () => {
    const a = await signedIn();
    assert.equal((await upload(null)).status, 401);
    assert.equal((await upload(a, {}, "https://evil.example")).status, 403);
  });

  test("an upload is kept as two files and served to its owner", async () => {
    const a = await signedIn();
    const res = await upload(a);
    assert.equal(res.status, 201);
    const { id, width, height } = (await res.json()) as { id: string; width: number; height: number };
    assert.deepEqual([width, height], [1600, 900]);
    assert.ok(existsSync(fileOf(a.userId, id)));

    const display = await get(`/api/images/${id}`, a.cookie);
    assert.equal(display.status, 200);
    assert.equal(display.headers.get("content-type"), "image/jpeg");
    assert.match(display.headers.get("cache-control") ?? "", /private.*immutable/);
    assert.equal((await display.arrayBuffer()).byteLength, 2_000);
    assert.equal((await (await get(`/api/images/${id}/thumb`, a.cookie)).arrayBuffer()).byteLength, 500);
  });

  test("someone else, or nobody, gets the same 404 as a picture that does not exist", async () => {
    const a = await signedIn();
    const b = await signedIn();
    const id = await uploaded(a);
    assert.equal((await get(`/api/images/${id}`, b.cookie)).status, 404);
    assert.equal((await get(`/api/images/${id}`)).status, 404);
    assert.equal((await get(`/api/images/${crypto.randomUUID()}`, a.cookie)).status, 404);
    // Only a uuid is an image id; anything else matches no route and reads no file.
    assert.equal((await get(`/api/images/..%2F..%2Fetc%2Fpasswd`, a.cookie)).status, 404);
    assert.equal((await get(`/api/images/${a.userId}%2F${id}`, a.cookie)).status, 404);
  });

  test("only small JPEGs with their size are taken", async () => {
    const a = await signedIn();
    assert.equal((await upload(a, { display: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])]) })).status, 400, "a PNG");
    assert.equal((await upload(a, { thumb: jpeg(70_000) })).status, 400, "thumb over 64 KiB");
    assert.equal((await upload(a, { display: jpeg(1_200_000) })).status, 413, "display over 1 MiB");
    assert.equal((await upload(a, { width: "0" })).status, 400);
    assert.equal((await upload(a, { height: "wide" })).status, 400);
  });

  test("the quota counts everything a person has uploaded", async () => {
    const a = await signedIn();
    const id = await uploaded(a);
    await getDb().update(images).set({ bytes: 250 * 1024 * 1024 - 1_000 }).where(eq(images.id, id));
    const res = await upload(a);
    assert.equal(res.status, 422);
    assert.match(((await res.json()) as { error: string }).error, /250 MB/);
    assert.equal((await upload(await signedIn())).status, 201, "another person's quota is their own");
  });

  test("a review takes the pictures it names, inside spoilers too, and deletes the ones it drops", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const [kept, dropped] = [await uploaded(a), await uploaded(a)];
    const body: Block[] = [picture(1, kept), { id: 2, type: "spoiler", text: [{ text: "x" }], children: [picture(3, dropped)] }];
    const first = (await (await saveBody(a, titleId, body)).json()) as Review;
    assert.ok((await rowOf(kept))!.reviewId !== null);
    assert.ok((await rowOf(dropped))!.reviewId !== null);
    assert.equal((await rowOf(dropped))!.unusedSince, null);

    await saveBody(a, titleId, [picture(1, kept)], first.revision);
    assert.equal(await rowOf(dropped), undefined, "the row is gone");
    assert.equal(existsSync(fileOf(a.userId, dropped)), false, "and so is the file, at once");
    assert.ok(existsSync(fileOf(a.userId, kept)));
  });

  test("a picture another of your reviews still names is handed over, not deleted", async (t) => {
    const a = await signedIn();
    // Each title answers as itself, so these are two reviews of two shows.
    tmdbReplies(t, (path) => ({ body: tvBody(Number(path.split("/")[2])) }));
    const [first, second] = [freshId(), freshId()];
    const shared = await uploaded(a);
    const one = (await (await saveBody(a, first, [picture(1, shared)])).json()) as Review;
    await saveBody(a, second, [picture(1, shared)]);
    await saveBody(a, first, [], one.revision);
    const row = (await rowOf(shared))!;
    assert.ok(row !== undefined && row.reviewId !== null);
    assert.ok(existsSync(fileOf(a.userId, shared)));
  });

  test("a body or header naming someone else's picture is refused", async (t) => {
    const a = await signedIn();
    const b = await signedIn();
    const titleId = show(t);
    const theirs = await uploaded(a);
    assert.equal((await saveBody(b, titleId, [picture(1, theirs)])).status, 422);
    assert.equal((await setHeader(b, titleId, { imageId: theirs })).status, 422);
    assert.equal((await rowOf(theirs))!.reviewId, null, "nothing was attached");
  });

  test("a header is an upload or a still, and switching to a still deletes the upload", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const id = await uploaded(a);
    const withUpload = (await (await setHeader(a, titleId, { imageId: id })).json()) as Review;
    assert.deepEqual(withUpload.header, { imageId: id });
    assert.ok((await rowOf(id))!.reviewId !== null);

    const withStill = (await (await setHeader(a, titleId, { backdropPath: "/3yEHM2HT2vrUtO93YzTJNgEfiZG.jpg" })).json()) as Review;
    assert.deepEqual(withStill.header, { backdropPath: "/3yEHM2HT2vrUtO93YzTJNgEfiZG.jpg" });
    assert.equal(await rowOf(id), undefined);
    assert.equal(existsSync(fileOf(a.userId, id)), false);

    for (const bad of [{ backdropPath: "https://evil.example/x.jpg" }, { backdropPath: "/../x.jpg" }, { imageId: id, backdropPath: "/a.jpg" }, { imageId: "nope" }]) {
      assert.equal((await setHeader(a, titleId, bad)).status, 400, JSON.stringify(bad));
    }
    const cleared = (await (await setHeader(a, titleId, null)).json()) as Review;
    assert.equal(cleared.header, null);
  });

  test("pictures unused for a day are swept, rows and files; used ones are not", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const [old, used, fresh] = [await uploaded(a), await uploaded(a), await uploaded(a)];
    await saveBody(a, titleId, [picture(1, used)]);
    await getDb().update(images).set({ unusedSince: sql`now() - interval '25 hours'`, createdAt: sql`now() - interval '3 days'` }).where(eq(images.id, old));
    await getDb().update(images).set({ createdAt: sql`now() - interval '3 days'` }).where(eq(images.id, used));

    await uploaded(a); // the sweep runs before each upload
    assert.equal(await rowOf(old), undefined);
    assert.equal(existsSync(fileOf(a.userId, old)), false);
    assert.ok(await rowOf(used));
    assert.ok(await rowOf(fresh), "unused for less than a day");
  });

  test("deleting a review deletes its pictures, files included", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const id = await uploaded(a);
    await saveBody(a, titleId, [picture(1, id)]);
    assert.equal((await send("DELETE", `/api/reviews/tv/${titleId}/review`, { cookie: a.cookie })).status, 204);
    assert.equal(await rowOf(id), undefined);
    assert.equal(existsSync(fileOf(a.userId, id)), false);
  });

  test("an upload never used is swept a day later by any save, not only the next upload", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const abandoned = await uploaded(a);
    await getDb().update(images).set({ unusedSince: sql`now() - interval '25 hours'` }).where(eq(images.id, abandoned));
    await saveBody(a, titleId, [{ id: 1, type: "paragraph", text: [{ text: "words" }] }]);
    assert.equal(await rowOf(abandoned), undefined);
    assert.equal(existsSync(fileOf(a.userId, abandoned)), false);
  });

  test("a picture is an upload or a link, not both", async (t) => {
    const a = await signedIn();
    const titleId = show(t);
    const id = await uploaded(a);
    const both: Block = { id: 1, type: "image", imageId: id, url: "https://example.com/a.jpg", caption: [], width: 1 };
    assert.equal((await saveBody(a, titleId, [both])).status, 400);
  });
});
