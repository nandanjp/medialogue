import { Hono } from "hono";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client.ts";
import { users } from "../db/schema.ts";
import type { AppEnv } from "../http/security.ts";
import { handleProblem, MAX_PUBLIC_NAME } from "./shared.ts";

const profile = z
  .strictObject({
    handle: z.string().trim().toLowerCase().optional(),
    publicName: z.string().trim().min(1).max(MAX_PUBLIC_NAME).optional(),
  })
  .refine((p) => p.handle !== undefined || p.publicName !== undefined, "nothing to change");

/** The public side of an account: the handle that addresses it and the name it signs with. */
export const profileRoutes = new Hono<AppEnv>().patch("/", async (c) => {
  const body = profile.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: `a handle, or a name of 1 to ${MAX_PUBLIC_NAME} characters` }, 400);
  const me = c.get("user");
  const { handle, publicName } = body.data;

  if (handle !== undefined) {
    const problem = handleProblem(handle);
    if (problem !== null) return c.json({ error: problem }, 422);
    const [taken] = await getDb().select({ id: users.id }).from(users).where(and(eq(users.handle, handle), ne(users.id, me.id)));
    if (taken !== undefined) return c.json({ error: "That handle is taken." }, 409);
  }

  try {
    const [row] = await getDb()
      .update(users)
      .set({ ...(handle === undefined ? {} : { handle }), ...(publicName === undefined ? {} : { publicName }) })
      .where(eq(users.id, me.id))
      .returning({ handle: users.handle, publicName: users.publicName });
    return c.json(row);
  } catch (e: unknown) {
    // Two people choosing one handle at once: the unique constraint decides.
    if ((e as { cause?: { code?: string } }).cause?.code === "23505" || (e as { code?: string }).code === "23505") return c.json({ error: "That handle is taken." }, 409);
    throw e;
  }
});
