import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { isSecureOrigin } from "../config.ts";
import type { Flow } from "./google.ts";
import { SESSION_DAYS } from "./sessions.ts";

/**
 * `__Host-` makes the browser refuse the cookie unless it is Secure, host-only
 * and Path=/, so a sibling subdomain cannot plant or shadow it. Plain HTTP in
 * development cannot have it.
 */
const name = (base: string): string => (isSecureOrigin() ? `__Host-${base}` : base);

const base = () => ({ httpOnly: true, secure: isSecureOrigin(), sameSite: "Lax" as const, path: "/" });

export const readSessionCookie = (c: Context): string | undefined => getCookie(c, name("session"));

export const setSessionCookie = (c: Context, token: string): void =>
  setCookie(c, name("session"), token, { ...base(), maxAge: SESSION_DAYS * 24 * 60 * 60 });

export const clearSessionCookie = (c: Context): void => {
  deleteCookie(c, name("session"), base());
};

/** Lax, not Strict: Google's redirect back is a cross-site navigation, and must carry it. */
export const setFlowCookie = (c: Context, flow: Flow): void =>
  setCookie(c, name("oauth"), Buffer.from(JSON.stringify(flow)).toString("base64url"), { ...base(), maxAge: 10 * 60 });

export function takeFlowCookie(c: Context): Flow | null {
  const raw = getCookie(c, name("oauth"));
  deleteCookie(c, name("oauth"), base());
  if (raw === undefined) return null;
  try {
    const flow = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<Flow>;
    if (typeof flow.state !== "string" || typeof flow.nonce !== "string" || typeof flow.verifier !== "string" || typeof flow.returnTo !== "string") return null;
    return flow as Flow;
  } catch {
    return null;
  }
}
