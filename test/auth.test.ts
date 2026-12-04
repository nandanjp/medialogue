import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { sessions, users } from "../src/db/schema.ts";
import { withinLimit } from "../src/http/rate-limit.ts";
import { cookieFrom, get, migrate, needsDb, send, signedIn } from "./helpers.ts";

describe("sessions", needsDb, () => {
  before(migrate);

  test("signed out, every API path answers 401 — including ones that do not exist", async () => {
    assert.equal((await get("/api/auth/me")).status, 401);
    assert.equal((await get("/api/library")).status, 401);
    assert.equal((await send("POST", "/api/anything")).status, 401);
  });

  test("a session reads its own user", async () => {
    const a = await signedIn("Ada");
    const res = await get("/api/auth/me", a.cookie);
    assert.equal(res.status, 200);
    const me = (await res.json()) as { id: string; displayName: string };
    assert.equal(me.id, a.userId);
    assert.equal(me.displayName, "Ada");
  });

  test("an unknown token is refused and its cookie cleared", async () => {
    const res = await get("/api/auth/me", "session=not-a-real-token");
    assert.equal(res.status, 401);
    assert.equal(cookieFrom(res, "session"), "");
  });

  test("an expired session is refused", async () => {
    const a = await signedIn();
    await getDb().update(sessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(sessions.userId, a.userId));
    assert.equal((await get("/api/auth/me", a.cookie)).status, 401);
  });

  test("only the token's hash is stored", async () => {
    const a = await signedIn();
    const [row] = await getDb().select().from(sessions).where(eq(sessions.userId, a.userId));
    assert.notEqual(row!.tokenHash, a.token);
    assert.equal(row!.tokenHash, createHash("sha256").update(a.token).digest("hex"));
  });

  test("a stale session slides its expiry and re-sends the cookie", async () => {
    const a = await signedIn();
    await getDb().update(sessions).set({ lastSeenAt: sql`now() - interval '2 hours'`, expiresAt: sql`now() + interval '1 day'` }).where(eq(sessions.userId, a.userId));
    const res = await get("/api/auth/me", a.cookie);
    assert.equal(cookieFrom(res, "session"), a.token);
    const [row] = await getDb().select().from(sessions).where(eq(sessions.userId, a.userId));
    assert.ok(row!.expiresAt.getTime() > Date.now() + 29 * 24 * 3600 * 1000);
  });

  test("a state-changing request from another origin, or none, is refused", async () => {
    const a = await signedIn();
    assert.equal((await send("POST", "/api/auth/sign-out", { cookie: a.cookie, origin: "https://evil.example" })).status, 403);
    assert.equal((await send("POST", "/api/auth/sign-out", { cookie: a.cookie, origin: null })).status, 403);
    assert.equal((await get("/api/auth/me", a.cookie)).status, 200, "still signed in");
  });

  test("signing out ends this session only", async () => {
    const a = await signedIn();
    const [otherToken] = [await (await import("../src/auth/sessions.ts")).createSession(a.userId)];
    const res = await send("POST", "/api/auth/sign-out", { cookie: a.cookie });
    assert.equal(res.status, 204);
    assert.equal((await get("/api/auth/me", a.cookie)).status, 401);
    assert.equal((await get("/api/auth/me", `session=${otherToken}`)).status, 200);
  });

  test("signing out everywhere ends every session of that user and nobody else's", async () => {
    const a = await signedIn();
    const b = await signedIn();
    const { createSession } = await import("../src/auth/sessions.ts");
    const aElsewhere = `session=${await createSession(a.userId)}`;

    assert.equal((await send("POST", "/api/auth/sign-out-everywhere", { cookie: a.cookie })).status, 204);
    assert.equal((await get("/api/auth/me", a.cookie)).status, 401);
    assert.equal((await get("/api/auth/me", aElsewhere)).status, 401);
    assert.equal((await get("/api/auth/me", b.cookie)).status, 200);
  });

  test("security headers are on API responses", async () => {
    const res = await get("/api/auth/me");
    const csp = res.headers.get("content-security-policy") ?? "";
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  });

  test("the rate limit counts within a window and refuses beyond it", async () => {
    const bucket = `test:${crypto.randomUUID()}`;
    for (let i = 0; i < 3; i += 1) assert.equal(await withinLimit(bucket, 3, 60), true);
    assert.equal(await withinLimit(bucket, 3, 60), false);
  });

  test("deleting a user deletes their sessions", async () => {
    const a = await signedIn();
    await getDb().delete(users).where(eq(users.id, a.userId));
    assert.equal((await getDb().select().from(sessions).where(eq(sessions.userId, a.userId))).length, 0);
  });
});
