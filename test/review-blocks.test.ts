import { test } from "node:test";
import assert from "node:assert/strict";
import type { Block } from "../src/reviews/model.ts";
import { fromKit, toKit } from "../web/src/lib/review-blocks.ts";

const uploaded = "3f1c2a9e-0000-4000-8000-000000000001";

const review: Block[] = [
  { id: 1, type: "paragraph", text: [{ text: "Opening", bold: true }] },
  { id: 2, type: "image", imageId: uploaded, aspect: 1.5, caption: [{ text: "A still" }], width: 0.8 },
  { id: 3, type: "image", url: "https://example.com/a.jpg", caption: [], width: 1 },
  { id: 4, type: "image", caption: [], width: 1 },
  {
    id: 5,
    type: "spoiler",
    text: [{ text: "The ending" }],
    children: [
      { id: 6, type: "paragraph", text: [{ text: "Hidden" }] },
      { id: 7, type: "image", imageId: uploaded, caption: [], width: 0.5 },
    ],
  },
  { id: 8, type: "bullet", text: [{ text: "Point" }], children: [{ id: 9, type: "bullet", text: [{ text: "Sub" }], children: [] }] },
  { id: 10, type: "video", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", caption: [] },
  { id: 11, type: "bookmark", url: "https://example.com", title: "Example" },
  { id: 12, type: "divider" },
];

test("an uploaded picture becomes the kit's src and ref; a linked one its src", () => {
  const kit = toKit(review);
  assert.deepEqual(kit[1], { id: 2, type: "image", src: `/api/images/${uploaded}`, ref: uploaded, aspect: 1.5, caption: [{ text: "A still" }], width: 0.8 });
  assert.deepEqual(kit[2], { id: 3, type: "image", src: "https://example.com/a.jpg", caption: [], width: 1 });
  assert.deepEqual(kit[3], { id: 4, type: "image", caption: [], width: 1 }, "an empty picture stays empty");
  const inside = (kit[4] as { children: { src?: string }[] }).children[1]!;
  assert.equal(inside.src, `/api/images/${uploaded}`, "inside a spoiler too");
});

test("a review survives the round trip through the editor's shape unchanged", () => {
  assert.deepEqual(fromKit(toKit(review)), review);
});

test("a picture the editor uploaded is stored by its id, never by its address", () => {
  const stored = fromKit([{ id: 1, type: "image", src: `/api/images/${uploaded}`, ref: uploaded, aspect: 1, caption: [], width: 1 }]);
  assert.deepEqual(stored[0], { id: 1, type: "image", imageId: uploaded, aspect: 1, caption: [], width: 1 });
});
