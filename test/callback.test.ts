import { before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db/client.ts";
import { users } from "../src/db/schema.ts";
import { cookieFrom, get, migrate, needsDb } from "./helpers.ts";

/** Starts a sign-in as a browser would, and returns what Google would hand back. */
async function start(returnTo = "/library") {
  const res = await get(`/api/auth/google/start?return=${encodeURIComponent(returnTo)}`);
  const flowCookie = cookieFrom(res, "oauth")!;
  const flow = JSON.parse(Buffer.from(flowCookie, "base64url").toString()) as { state: string; nonce: string; verifier: string };
  return { flow, cookie: `oauth=${flowCookie}` };
}

/** Stands in for Google's token endpoint, and records what it was sent. */
function googleReturns(t: TestContext, claims: Record<string, unknown>) {
  const sent: URLSearchParams[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    sent.push(new URLSearchParams(init.body as URLSearchParams));
    const idToken = ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
    return new Response(JSON.stringify({ id_token: idToken }), { headers: { "content-type": "application/json" } });
  });
  return sent;
}

const identity = (nonce: string, sub: string, email: string) => ({
  iss: "https://accounts.google.com",
  aud: process.env.GOOGLE_CLIENT_ID,
  exp: Date.now() / 1000 + 300,
  nonce,
  sub,
  email,
  email_verified: true,
  name: "Grace",
});

describe("Google callback", needsDb, () => {
  before(migrate);

  test("signs a new person in, then recognises them by sub when their email changes", async (t) => {
    const sub = `g-${crypto.randomUUID()}`;

    const first = await start();
    const sent = googleReturns(t, identity(first.flow.nonce, sub, "old@example.test"));
    const res = await get(`/api/auth/google/callback?state=${first.flow.state}&code=abc`, first.cookie);

    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "http://localhost:5173/library");
    assert.equal(sent[0]!.get("code_verifier"), first.flow.verifier, "PKCE verifier sent to Google");
    const session = cookieFrom(res, "session");
    assert.ok(session !== undefined && session.length > 0);
    assert.equal(cookieFrom(res, "oauth"), "", "the flow cookie is spent");

    const me = (await (await get("/api/auth/me", `session=${session}`)).json()) as { id: string; email: string };
    assert.equal(me.email, "old@example.test");

    t.mock.restoreAll();
    const second = await start("/");
    googleReturns(t, identity(second.flow.nonce, sub, "new@example.test"));
    const again = await get(`/api/auth/google/callback?state=${second.flow.state}&code=def`, second.cookie);
    const session2 = cookieFrom(again, "session")!;
    assert.notEqual(session2, session, "a fresh session id on every sign-in");

    const rows = await getDb().select().from(users).where(eq(users.googleSub, sub));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.id, me.id);
    assert.equal(rows[0]!.email, "new@example.test");
  });

  test("a state that does not match this browser's flow signs nobody in", async (t) => {
    const { flow, cookie } = await start();
    const sent = googleReturns(t, identity(flow.nonce, "x", "x@example.test"));
    const res = await get(`/api/auth/google/callback?state=forged&code=abc`, cookie);
    assert.equal(res.headers.get("location"), "http://localhost:5173/?signin=expired");
    assert.equal(cookieFrom(res, "session"), undefined);
    assert.equal(sent.length, 0, "the code is never exchanged");
  });

  test("a callback with no flow cookie signs nobody in", async () => {
    const res = await get(`/api/auth/google/callback?state=s&code=abc`);
    assert.equal(res.headers.get("location"), "http://localhost:5173/?signin=expired");
  });

  test("a token for another sign-in's nonce is refused", async (t) => {
    const { flow, cookie } = await start();
    googleReturns(t, identity("someone-elses-nonce", "y", "y@example.test"));
    const res = await get(`/api/auth/google/callback?state=${flow.state}&code=abc`, cookie);
    assert.equal(res.headers.get("location"), "http://localhost:5173/?signin=failed");
    assert.equal(cookieFrom(res, "session"), undefined);
  });

  test("cancelling at Google comes back as cancelled", async () => {
    const { flow, cookie } = await start();
    const res = await get(`/api/auth/google/callback?state=${flow.state}&error=access_denied`, cookie);
    assert.equal(res.headers.get("location"), "http://localhost:5173/?signin=cancelled");
  });
});
