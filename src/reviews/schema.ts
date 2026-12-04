import { z } from "zod";
import { embedFor, isSafeUrl, type Block } from "./model.ts";

/** Room for a very long review, and a ceiling well short of anything abusive. */
export const MAX_BLOCKS = 2_000;
const MAX_DEPTH = 8;

const url = z.string().max(2_000).refine(isSafeUrl, "expected an http, https or mailto address");
/** Anything a reader's browser will fetch or open on its own is https only (ADR-0008). */
const webUrl = z.string().max(2_000).refine((u) => /^https:\/\//i.test(u), "expected an https address");

const span = z.strictObject({
  text: z.string().max(20_000),
  bold: z.literal(true).optional(),
  italic: z.literal(true).optional(),
  strike: z.literal(true).optional(),
  code: z.literal(true).optional(),
  href: url.optional(),
});
const text = z.array(span).max(500);
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

const block: z.ZodType<Block> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.strictObject({ id, type: z.literal("paragraph"), text }),
    z.strictObject({ id, type: z.literal("heading"), level: z.union([z.literal(1), z.literal(2), z.literal(3)]), text }),
    z.strictObject({ id, type: z.enum(["bullet", "numbered"]), text, children: z.array(block) }),
    z.strictObject({ id, type: z.literal("spoiler"), text, children: z.array(block) }),
    z.strictObject({ id, type: z.literal("check"), checked: z.boolean(), text, children: z.array(block) }),
    z.strictObject({ id, type: z.literal("quote"), text }),
    z.strictObject({ id, type: z.literal("divider") }),
    z
      .strictObject({ id, type: z.literal("image"), imageId: z.uuid().optional(), url: webUrl.optional(), aspect: z.number().min(0.05).max(20).optional(), caption: text, width: z.number().min(0.2).max(1) })
      .refine((b) => b.imageId === undefined || b.url === undefined, "a picture is an upload or a link, not both"),
    // Empty until the writer pastes one; a video must be one the player can embed.
    z.strictObject({ id, type: z.literal("video"), url: z.literal("").or(webUrl.refine((u) => embedFor(u) !== null, "expected a YouTube or Vimeo link")), caption: text }),
    z.strictObject({ id, type: z.literal("bookmark"), url: z.literal("").or(webUrl), title: z.string().max(500) }),
  ]),
);

/** Counts blocks and depth together, since a schema cannot say "at most n in all". */
function measure(blocks: Block[], depth = 1): { count: number; depth: number } {
  let count = 0;
  let deepest = depth;
  for (const b of blocks) {
    count += 1;
    if ("children" in b && b.children.length > 0) {
      const inner = measure(b.children, depth + 1);
      count += inner.count;
      deepest = Math.max(deepest, inner.depth);
    }
  }
  return { count, depth: deepest };
}

export const putBody = z
  .strictObject({
    blocks: z.array(block),
    /** The revision this edit was made on; the save is refused if it has moved on. */
    revision: z.number().int().min(0),
  })
  .superRefine((value, ctx) => {
    const { count, depth } = measure(value.blocks);
    if (count > MAX_BLOCKS) ctx.addIssue({ code: "custom", message: `a document holds at most ${MAX_BLOCKS} blocks` });
    if (depth > MAX_DEPTH) ctx.addIssue({ code: "custom", message: `blocks nest at most ${MAX_DEPTH} deep` });
  });
