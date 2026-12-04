import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { createApp } from "../src/app.ts";
import { createSession } from "../src/auth/sessions.ts";
import { getDb } from "../src/db/client.ts";
import { runMigrations } from "../src/db/migrations.ts";
import { users } from "../src/db/schema.ts";

process.env.GOOGLE_CLIENT_ID ??= "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET ??= "test-secret";
// Uploaded files go somewhere thrown away, never into the working tree.
process.env.IMAGES_DIR ??= mkdtempSync(join(tmpdir(), "medialogue-images-"));

export const ORIGIN = "http://localhost:5173";

/** Database tests skip locally without DATABASE_URL; CI always sets it. */
export const needsDb = process.env.DATABASE_URL === undefined ? { skip: "DATABASE_URL not set" } : {};

/** Idempotent, and safe while other test files do the same (ADR-0007). */
export async function migrate(): Promise<void> {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await runMigrations(sql, "./drizzle");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export type Person = { userId: string; token: string; cookie: string };

/**
 * A user with a live session, made without Google. Every user-scoped route's
 * tests use two of these to prove one cannot see or change the other's rows.
 */
export async function signedIn(name = "Test Person"): Promise<Person> {
  const sub = `test-${crypto.randomUUID()}`;
  const [user] = await getDb()
    .insert(users)
    .values({ googleSub: sub, email: `${sub}@example.test`, displayName: name })
    .returning({ id: users.id });
  const token = await createSession(user!.id);
  return { userId: user!.id, token, cookie: `session=${token}` };
}

const app = createApp();

export const get = (path: string, cookie?: string) =>
  app.request(path, { headers: cookie === undefined ? {} : { cookie } });

/** Same-origin by default, as the SPA's own requests are. */
export const send = (method: string, path: string, { cookie, body, origin = ORIGIN }: { cookie?: string; body?: unknown; origin?: string | null } = {}) =>
  app.request(path, {
    method,
    headers: {
      ...(cookie === undefined ? {} : { cookie }),
      ...(origin === null ? {} : { origin }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** A cookie value out of a response's Set-Cookie headers, or undefined. */
export function cookieFrom(res: Response, name: string): string | undefined {
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const [key, value] = pair!.split("=");
    if (key === name) return value;
  }
  return undefined;
}
