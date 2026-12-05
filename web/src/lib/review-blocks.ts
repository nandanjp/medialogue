/**
 * Reviews are stored in medialogue's own shape (src/reviews/model.ts), which the
 * server validates; the editor is the kit's, with its own image fields. This is
 * the one place the two meet. Every other block, the spoiler included, is the
 * same shape on both sides.
 *
 *   stored  { type: "image", imageId: "…" }   ↔  kit  { type: "image", src: "/api/images/…", ref: "…" }
 *   stored  { type: "image", url: "https://…" } ↔  kit  { type: "image", src: "https://…" }
 */
import type { Block as Stored } from "../../../src/reviews/model.ts";
import { type AnyBlock } from "@kujoforall/paper-ui/lib/document";

const imageUrl = (id: string) => `/api/images/${id}`;

export function toKit(blocks: Stored[]): AnyBlock[] {
  return blocks.map((b): AnyBlock => {
    if (b.type === "image") {
      const { imageId, url, ...rest } = b;
      return imageId !== undefined ? { ...rest, src: imageUrl(imageId), ref: imageId } : url !== undefined ? { ...rest, src: url } : rest;
    }
    if ("children" in b) return { ...b, children: toKit(b.children) } as AnyBlock;
    return b as AnyBlock;
  });
}

export function fromKit(blocks: AnyBlock[]): Stored[] {
  return blocks.map((b): Stored => {
    if (b.type === "image") {
      const { src, ref, ...rest } = b as Extract<AnyBlock, { type: "image" }>;
      return (ref !== undefined ? { ...rest, imageId: ref } : src !== undefined ? { ...rest, url: src } : rest) as Stored;
    }
    const children = (b as { children?: AnyBlock[] }).children;
    if (Array.isArray(children)) return { ...b, children: fromKit(children) } as Stored;
    return b as Stored;
  });
}
