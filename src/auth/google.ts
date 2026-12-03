import { createHash, randomBytes } from "node:crypto";
import { googleClientId, googleClientSecret, publicOrigin } from "../config.ts";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
/** Tolerated clock difference when checking `exp`. */
const SKEW_SECONDS = 60;

export const redirectUri = (): string => `${publicOrigin()}/api/auth/google/callback`;

/** What the browser carries between /start and /callback, in a short-lived cookie. */
export type Flow = { state: string; nonce: string; verifier: string; returnTo: string };

const random = (): string => randomBytes(32).toString("base64url");

export function beginFlow(returnTo: string): { flow: Flow; url: string } {
  const flow: Flow = { state: random(), nonce: random(), verifier: random(), returnTo };
  const challenge = createHash("sha256").update(flow.verifier).digest("base64url");
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    // Someone with several Google accounts chooses, rather than getting whichever is active.
    prompt: "select_account",
  }).toString();
  return { flow, url: url.toString() };
}

export type GoogleIdentity = { sub: string; email: string; name: string; picture: string | null };

export class SignInError extends Error {}

/**
 * Checks an ID token's claims. The signature is not checked: the token came
 * straight from Google's token endpoint over TLS, which OIDC Core §3.1.3.7
 * accepts in place of it (ADR-0005). Never call this on a token from anywhere else.
 */
export function identityFromIdToken(idToken: string, expectedNonce: string, nowSeconds = Date.now() / 1000): GoogleIdentity {
  const payload = idToken.split(".")[1];
  if (payload === undefined) throw new SignInError("malformed id token");

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new SignInError("malformed id token");
  }

  if (typeof claims.iss !== "string" || !ISSUERS.has(claims.iss)) throw new SignInError("wrong issuer");
  if (claims.aud !== googleClientId()) throw new SignInError("wrong audience");
  if (typeof claims.exp !== "number" || claims.exp + SKEW_SECONDS < nowSeconds) throw new SignInError("expired");
  if (claims.nonce !== expectedNonce) throw new SignInError("nonce mismatch");
  if (typeof claims.sub !== "string" || claims.sub === "") throw new SignInError("no subject");
  if (typeof claims.email !== "string" || claims.email_verified !== true) throw new SignInError("email not verified");

  const name = typeof claims.name === "string" && claims.name.trim() !== "" ? claims.name.trim() : claims.email;
  const picture = typeof claims.picture === "string" && claims.picture.startsWith("https://") ? claims.picture : null;
  return { sub: claims.sub, email: claims.email, name, picture };
}

/** Exchanges the authorization code (with the PKCE verifier) for Google's identity. */
export async function completeFlow(code: string, flow: Flow): Promise<GoogleIdentity> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) throw new SignInError(`token exchange failed: ${res.status}`);
  const body = (await res.json()) as { id_token?: unknown };
  if (typeof body.id_token !== "string") throw new SignInError("no id token");
  return identityFromIdToken(body.id_token, flow.nonce);
}

/** Only a path on this site: `//evil.example` and `/\evil.example` are other sites to a browser. */
export function safeReturnTo(value: string | undefined): string {
  if (value === undefined || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}
