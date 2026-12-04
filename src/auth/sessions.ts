import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { sessions, users } from "../db/schema.ts";
import type { SessionUser } from "./account.ts";

export type { SessionUser };

export const SESSION_DAYS = 30;
/** Sliding expiry is written at most this often, not on every request. */
const TOUCH_EVERY_MS = 60 * 60 * 1000;


const hash = (token: string): string => createHash("sha256").update(token).digest("hex");

/** 256 bits from the CSPRNG: unguessable, so a plain hash suffices — no salt or KDF. */
export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await getDb()
    .insert(sessions)
    .values({
      tokenHash: hash(token),
      userId,
      expiresAt: sql`now() + make_interval(days => ${SESSION_DAYS})`,
    });
  return token;
}

/**
 * The user a token belongs to, or null. `touched` says the expiry moved, so
 * the caller re-sends the cookie with a fresh lifetime.
 */
export async function findSession(token: string): Promise<{ user: SessionUser; touched: boolean } | null> {
  const tokenHash = hash(token);
  const [row] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      handle: users.handle,
      publicName: users.publicName,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);

  if (row === undefined) return null;

  const { lastSeenAt, ...user } = row;
  const touched = Date.now() - lastSeenAt.getTime() > TOUCH_EVERY_MS;
  if (touched) {
    await getDb()
      .update(sessions)
      .set({ lastSeenAt: sql`now()`, expiresAt: sql`now() + make_interval(days => ${SESSION_DAYS})` })
      .where(eq(sessions.tokenHash, tokenHash));
  }
  return { user, touched };
}

export async function deleteSession(token: string): Promise<void> {
  await getDb().delete(sessions).where(eq(sessions.tokenHash, hash(token)));
}

export async function deleteAllSessions(userId: string): Promise<void> {
  await getDb().delete(sessions).where(eq(sessions.userId, userId));
}
