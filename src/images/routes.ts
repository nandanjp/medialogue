import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { withinLimit } from "../http/rate-limit.ts";
import { optionalUser, type AppEnv } from "../http/security.ts";
import { readImage } from "./files.ts";
import { addImage, ImageRuleError, viewable } from "./store.ts";

/** Under the browser's targets (ADR-0010), with room to be exact about them. */
export const MAX_DISPLAY_BYTES = 1_048_576;
export const MAX_THUMB_BYTES = 65_536;
const MAX_UPLOAD_BYTES = MAX_DISPLAY_BYTES + MAX_THUMB_BYTES + 16_384;
const UPLOADS_PER_HOUR = 120;

/** The JPEG start-of-image marker. The bytes are never decoded here. */
const looksLikeJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

async function filePart(value: unknown, name: string, max: number): Promise<Uint8Array | string> {
  if (!(value instanceof File)) return `${name}: expected a file`;
  if (value.size > max) return `${name}: larger than ${max} bytes`;
  const bytes = new Uint8Array(await value.arrayBuffer());
  return looksLikeJpeg(bytes) ? bytes : `${name}: not a JPEG`;
}

const dimension = z.coerce.number().int().min(1).max(4_000);

export const imageRoutes = new Hono<AppEnv>()
  .post(
    "/",
    bodyLimit({ maxSize: MAX_UPLOAD_BYTES, onError: (c) => c.json({ error: "That picture is too large to keep." }, 413) }),
    async (c) => {
      const userId = c.get("user").id;
      if (!(await withinLimit(`upload:${userId}`, UPLOADS_PER_HOUR, 3_600))) return c.json({ error: "Too many pictures in an hour. Try again later." }, 429);

      const form = await c.req.parseBody().catch(() => undefined);
      if (form === undefined) return c.json({ error: "expected a multipart form" }, 400);
      const width = dimension.safeParse(form.width);
      const height = dimension.safeParse(form.height);
      if (!width.success || !height.success) return c.json({ error: "width and height: expected whole numbers of pixels" }, 400);
      const display = await filePart(form.display, "display", MAX_DISPLAY_BYTES);
      if (typeof display === "string") return c.json({ error: display }, 400);
      const thumb = await filePart(form.thumb, "thumb", MAX_THUMB_BYTES);
      if (typeof thumb === "string") return c.json({ error: thumb }, 400);

      try {
        return c.json(await addImage(userId, display, thumb, width.data, height.data), 201);
      } catch (e: unknown) {
        if (e instanceof ImageRuleError) return c.json({ error: e.message }, 422);
        throw e;
      }
    },
  )

  // Reachable signed out (named public in security.ts); who may see what is decided here.
  .get("/:id{[0-9a-f-]{36}}/:size{thumb}?", async (c) => {
    const id = c.req.param("id");
    const image = await viewable(id, (await optionalUser(c))?.id ?? null);
    // The same answer for "no such picture" and "not yours to see".
    if (image === undefined) return c.json({ error: "not found" }, 404);
    const bytes = await readImage(image.userId, image.id, c.req.param("size") === "thumb" ? "thumb" : "display").catch(() => undefined);
    if (bytes === undefined) return c.json({ error: "not found" }, 404);
    return c.body(new Uint8Array(bytes), 200, {
      "content-type": "image/jpeg",
      // An id's bytes never change; only the browser that was allowed it keeps a copy.
      "cache-control": "private, max-age=31536000, immutable",
    });
  });
