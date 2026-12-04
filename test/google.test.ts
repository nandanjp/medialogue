import { test } from "node:test";
import assert from "node:assert/strict";
import { cookieFrom, get } from "./helpers.ts";
import { identityFromIdToken, safeReturnTo, SignInError } from "../src/auth/google.ts";

const NOW = 1_800_000_000;
const token = (claims: Record<string, unknown>) =>
  ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
const good = {
  iss: "https://accounts.google.com",
  aud: process.env.GOOGLE_CLIENT_ID,
  exp: NOW + 300,
  nonce: "n",
  sub: "1234",
  email: "a@example.test",
  email_verified: true,
  name: "A Person",
  picture: "https://lh3.googleusercontent.com/a",
};

test("a valid ID token yields Google's identity", () => {
  assert.deepEqual(identityFromIdToken(token(good), "n", NOW), {
    sub: "1234",
    email: "a@example.test",
    name: "A Person",
    picture: "https://lh3.googleusercontent.com/a",
  });
});

for (const [why, change] of [
  ["another issuer", { iss: "https://evil.example" }],
  ["another client's token", { aud: "someone-else" }],
  ["an expired token", { exp: NOW - 120 }],
  ["a replayed nonce", { nonce: "other" }],
  ["an unverified email", { email_verified: false }],
  ["no subject", { sub: "" }],
] as const) {
  test(`refuses ${why}`, () => {
    assert.throws(() => identityFromIdToken(token({ ...good, ...change }), "n", NOW), SignInError);
  });
}

test("refuses a token that is not three base64url parts of JSON", () => {
  assert.throws(() => identityFromIdToken("garbage", "n", NOW), SignInError);
  assert.throws(() => identityFromIdToken("a.!!!.c", "n", NOW), SignInError);
});

test("a missing name falls back to the email; a non-https picture is dropped", () => {
  const id = identityFromIdToken(token({ ...good, name: " ", picture: "http://x" }), "n", NOW);
  assert.equal(id.name, "a@example.test");
  assert.equal(id.picture, null);
});

test("return paths stay on this site", () => {
  assert.equal(safeReturnTo("/library?tab=watching"), "/library?tab=watching");
  for (const bad of [undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "library"]) {
    assert.equal(safeReturnTo(bad), "/");
  }
});

test("/start sends the browser to Google with PKCE and remembers the flow", async () => {
  const res = await get("/api/auth/google/start?return=//evil.example");
  assert.equal(res.status, 302);

  const url = new URL(res.headers.get("location")!);
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:5173/api/auth/google/callback");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("scope"), "openid email profile");

  const flow = JSON.parse(Buffer.from(cookieFrom(res, "oauth")!, "base64url").toString());
  assert.equal(url.searchParams.get("state"), flow.state);
  assert.equal(url.searchParams.get("nonce"), flow.nonce);
  assert.notEqual(url.searchParams.get("code_challenge"), flow.verifier, "the verifier itself never leaves");
  assert.equal(flow.returnTo, "/", "an off-site return path is replaced");
});
