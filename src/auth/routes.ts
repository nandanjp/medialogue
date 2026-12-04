import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
import { removeUserImages } from "../images/files.ts";
import { publicOrigin } from "../config.ts";
import { getDb } from "../db/client.ts";
import { users } from "../db/schema.ts";
import { withinLimit } from "../http/rate-limit.ts";
import { clientIp, type AppEnv } from "../http/security.ts";
import { clearSessionCookie, setFlowCookie, setSessionCookie, takeFlowCookie } from "./cookies.ts";
import { beginFlow, completeFlow, safeReturnTo, SignInError } from "./google.ts";
import { createSession, deleteAllSessions, deleteSession } from "./sessions.ts";

/** Per address, per ten minutes. Generous: each attempt needs a real trip through Google. */
const SIGN_IN_LIMIT = 30;

/** Back to the sign-in page with a reason the page knows how to word. */
const failed = (reason: "cancelled" | "expired" | "failed" | "busy") => `${publicOrigin()}/?signin=${reason}`;

export const authRoutes = new Hono<AppEnv>()
  .get("/google/start", (c) => {
    const { flow, url } = beginFlow(safeReturnTo(c.req.query("return")));
    setFlowCookie(c, flow);
    return c.redirect(url, 302);
  })

  .get("/google/callback", async (c) => {
    const flow = takeFlowCookie(c);
    const { state, code, error } = c.req.query();

    if (error !== undefined) return c.redirect(failed("cancelled"), 302);
    // No cookie, or a different one: this browser did not start this sign-in.
    if (flow === null || state === undefined || state !== flow.state || code === undefined) {
      return c.redirect(failed("expired"), 302);
    }
    if (!(await withinLimit(`sign-in:${clientIp(c)}`, SIGN_IN_LIMIT, 600))) {
      return c.redirect(failed("busy"), 302);
    }

    let identity;
    try {
      identity = await completeFlow(code, flow);
    } catch (e: unknown) {
      console.error(`sign-in failed: ${e instanceof SignInError ? e.message : String(e)}`);
      return c.redirect(failed("failed"), 302);
    }

    const [user] = await getDb()
      .insert(users)
      .values({ googleSub: identity.sub, email: identity.email, displayName: identity.name, avatarUrl: identity.picture })
      .onConflictDoUpdate({
        target: users.googleSub,
        set: { email: sql`excluded.email`, displayName: sql`excluded.display_name`, avatarUrl: sql`excluded.avatar_url` },
      })
      .returning({ id: users.id });
    if (user === undefined) return c.redirect(failed("failed"), 302);

    // Always a new token: a session id is never carried across a sign-in.
    setSessionCookie(c, await createSession(user.id));
    return c.redirect(`${publicOrigin()}${flow.returnTo}`, 302);
  })

  .get("/me", (c) => c.json(c.get("user")))

  .post("/sign-out", async (c) => {
    await deleteSession(c.get("sessionToken"));
    clearSessionCookie(c);
    return c.body(null, 204);
  })

  .post("/sign-out-everywhere", async (c) => {
    await deleteAllSessions(c.get("user").id);
    clearSessionCookie(c);
    return c.body(null, 204);
  })

  /**
   * Deletes the account and everything it made: sessions, library, reviews and
   * pictures, by the database's cascades, then the pictures' files. Titles stay;
   * they are TMDB's, shared by everyone. Asks for a confirmation in the body so
   * a stray request cannot do it.
   */
  .delete("/account", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { confirm?: unknown } | null;
    if (body?.confirm !== "delete my account") return c.json({ error: 'confirm with { "confirm": "delete my account" }' }, 400);
    const userId = c.get("user").id;
    await getDb().delete(users).where(eq(users.id, userId));
    // After the rows: a failure here leaves files nothing can reach, not a person half-deleted.
    await removeUserImages(userId).catch((e: unknown) => console.error(`removing pictures of a deleted account failed: ${String(e)}`));
    clearSessionCookie(c);
    return c.body(null, 204);
  });
