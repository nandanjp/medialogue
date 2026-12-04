import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { createApp } from "../src/app.ts";
import { getDb } from "../src/db/client.ts";
import { images, libraryEntries, reviews, sessions, users } from "../src/db/schema.ts";
import { get, migrate, needsDb, ORIGIN, send, signedIn, type Person } from "./helpers.ts";
import { freshId, tmdbReplies, tvBody } from "./tmdb.ts";

async function uploadFor(who: Person): Promise<string> {
  const form = new FormData();
  const jpeg = new Uint8Array(1_000);
  jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
  form.set("display", new Blob([jpeg]), "d.jpg");
  form.set("thumb", new Blob([jpeg]), "t.jpg");
  form.set("width", "10");
  form.set("height", "10");
  const res = await createApp().request("/api/images", { method: "POST", body: form, headers: { cookie: who.cookie, origin: ORIGIN } });
  return ((await res.json()) as { id: string }).id;
}

describe("deleting an account", needsDb, () => {
  before(migrate);

  test("needs the exact confirmation and this site", async () => {
    const a = await signedIn();
    assert.equal((await send("DELETE", "/api/auth/account", { cookie: a.cookie, body: {} })).status, 400);
    assert.equal((await send("DELETE", "/api/auth/account", { cookie: a.cookie, body: { confirm: "yes" } })).status, 400);
    assert.equal((await send("DELETE", "/api/auth/account", { cookie: a.cookie, body: { confirm: "delete my account" }, origin: "https://evil.example" })).status, 403);
    assert.equal((await get("/api/auth/me", a.cookie)).status, 200, "still there");
  });

  test("removes everything the person made, files included, and nobody else's", async (t) => {
    const id = freshId();
    tmdbReplies(t, () => ({ body: tvBody(id) }));
    const [a, b] = [await signedIn(), await signedIn()];
    for (const who of [a, b]) {
      await send("PUT", `/api/library/tv/${id}`, { cookie: who.cookie, body: { status: "watching" } });
      const picture = await uploadFor(who);
      await send("PUT", `/api/reviews/tv/${id}/review/body`, { cookie: who.cookie, body: { blocks: [{ id: 1, type: "image", imageId: picture, caption: [], width: 1 }], revision: 0 } });
    }
    const folder = join(process.env.IMAGES_DIR!, a.userId);
    assert.ok(existsSync(folder));

    const res = await send("DELETE", "/api/auth/account", { cookie: a.cookie, body: { confirm: "delete my account" } });
    assert.equal(res.status, 204);

    for (const [table, column] of [[sessions, sessions.userId], [libraryEntries, libraryEntries.userId], [reviews, reviews.userId], [images, images.userId], [users, users.id]] as const) {
      assert.equal((await getDb().select().from(table).where(eq(column, a.userId))).length, 0);
      assert.equal((await getDb().select().from(table).where(eq(column, b.userId))).length, 1, "the other person keeps theirs");
    }
    assert.equal(existsSync(folder), false);
    assert.ok(existsSync(join(process.env.IMAGES_DIR!, b.userId)));
    assert.equal((await get("/api/auth/me", a.cookie)).status, 401);
  });
});
