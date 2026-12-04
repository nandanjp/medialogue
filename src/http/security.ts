import type { Context, MiddlewareHandler } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "../auth/cookies.ts";
import { findSession, type SessionUser } from "../auth/sessions.ts";
import { publicOrigin } from "../config.ts";

export type AppEnv = { Variables: { user: SessionUser; sessionToken: string } };

/**
 * Scripts, styles and requests from this site only. Pictures from any https
 * host and YouTube or Vimeo players, because reviews may embed them
 * (ADR-0008, ADR-0010).
 */
export const headers = (): MiddlewareHandler =>
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "https:", "data:"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameSrc: ["https://www.youtube-nocookie.com", "https://player.vimeo.com"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
    },
    referrerPolicy: "strict-origin-when-cross-origin",
  });

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * A state-changing request must come from a page on this site. SameSite=Lax
 * already withholds the cookie from most cross-site requests; this closes the
 * rest, including same-site subdomains Lax does not distinguish.
 */
export const sameOrigin = (): MiddlewareHandler => async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method) && c.req.header("origin") !== publicOrigin()) {
    return c.json({ error: "cross-origin request refused" }, 403);
  }
  await next();
};

/** Reachable signed out. Everything else under /api requires a session. */
const PUBLIC_API = new Set(["/api/auth/google/start", "/api/auth/google/callback"]);

/**
 * Reads of uploaded pictures are reachable signed out, because a public
 * review's pictures will be (ADR-0010); the route decides who sees what.
 */
const isPublic = (method: string, path: string): boolean =>
  PUBLIC_API.has(path) || (method === "GET" && (path.startsWith("/api/images/") || path.startsWith("/api/public/")));

/**
 * Default deny: a route is public only if named above, so a new route that
 * forgets to ask for a session still gets one required.
 */
export const requireSession = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (isPublic(c.req.method, c.req.path)) return next();

  const token = readSessionCookie(c);
  const found = token === undefined ? null : await findSession(token);
  if (token === undefined || found === null) {
    if (token !== undefined) clearSessionCookie(c);
    return c.json({ error: "not signed in" }, 401);
  }

  c.set("user", found.user);
  c.set("sessionToken", token);
  if (found.touched) setSessionCookie(c, token);
  await next();
};

/** The signed-in user if there is one, for public routes that show more to some people. */
export async function optionalUser(c: Context): Promise<SessionUser | null> {
  const token = readSessionCookie(c);
  return token === undefined ? null : ((await findSession(token))?.user ?? null);
}

/** The request's address as Cloudflare saw it; inside the cluster there is none. */
export const clientIp = (c: Context): string => c.req.header("cf-connecting-ip") ?? "local";
