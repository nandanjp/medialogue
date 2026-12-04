import { sendWithProgress } from "@/lib/upload.ts";

/**
 * Turns a picture off a phone, a camera or the clipboard into what is actually
 * uploaded: two small JPEGs (ADR-0010). The original never leaves this file,
 * and a canvas writes no EXIF, so neither copy says where it was taken.
 */
const DISPLAY_EDGE = 1600;
const THUMB_EDGE = 400;
/** Under the server's ceilings (1 MiB and 64 KiB), with room for it to be exact about them. */
const DISPLAY_BYTES = 1_000_000;
const THUMB_BYTES = 60_000;
const QUALITIES = [0.82, 0.72, 0.6, 0.5, 0.4];

/**
 * Draws `source` at a new size. A canvas asked to shrink a picture to a quarter
 * or less in one go skips pixels and the result shimmers, so it is halved until
 * the last step is a small one.
 */
function resized(source: CanvasImageSource, fromWidth: number, fromHeight: number, width: number, height: number): HTMLCanvasElement {
  let current = source;
  let w = fromWidth;
  let h = fromHeight;
  const draw = (toWidth: number, toHeight: number): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = toWidth;
    canvas.height = toHeight;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("This browser could not resize the picture.");
    // JPEG has no transparency; without this a cut-out PNG comes out on black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, toWidth, toHeight);
    context.imageSmoothingQuality = "high";
    context.drawImage(current, 0, 0, toWidth, toHeight);
    return canvas;
  };
  while (w / 2 >= width && h / 2 >= height) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    current = draw(w, h);
  }
  return draw(width, height);
}

const encode = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob === null ? reject(new Error("This browser could not save the picture.")) : resolve(blob)), "image/jpeg", quality);
  });

/** The best quality that fits. Photographs fit at the first; noise and fine grain may not. */
async function jpegUnder(canvas: HTMLCanvasElement, limit: number): Promise<Blob> {
  let blob = await encode(canvas, QUALITIES[0] ?? 0.82);
  for (const quality of QUALITIES.slice(1)) {
    if (blob.size <= limit) break;
    blob = await encode(canvas, quality);
  }
  if (blob.size > limit) throw new Error("That picture would not shrink far enough to keep.");
  return blob;
}

export async function prepareImage(file: File): Promise<{ display: Blob; thumb: Blob; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    // Turned the right way up from the EXIF orientation, which is the default.
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This browser cannot open that kind of image.");
  }
  try {
    const scale = Math.min(1, DISPLAY_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const display = resized(bitmap, bitmap.width, bitmap.height, width, height);
    const thumbScale = Math.min(1, THUMB_EDGE / Math.max(width, height));
    const thumb = resized(display, width, height, Math.max(1, Math.round(width * thumbScale)), Math.max(1, Math.round(height * thumbScale)));
    return { display: await jpegUnder(display, DISPLAY_BYTES), thumb: await jpegUnder(thumb, THUMB_BYTES), width, height };
  } finally {
    // A 24 MP bitmap is about 100 MB; the next file should not wait for the collector.
    bitmap.close();
  }
}

/** Making the copies is the slow half for a camera file; sending them is quick. */
const PREPARED = 0.6;

export type Uploaded = { id: string; width: number; height: number };

/** Prepares a picture and uploads it, reporting progress from 0 to 1. */
export async function uploadImage(file: File, report: (progress: number) => void = () => {}): Promise<Uploaded> {
  const { display, thumb, width, height } = await prepareImage(file);
  report(PREPARED);
  const form = new FormData();
  form.set("display", display, "display.jpg");
  form.set("thumb", thumb, "thumb.jpg");
  form.set("width", String(width));
  form.set("height", String(height));
  const { status, body } = await sendWithProgress("/api/images", form, (sent) => report(PREPARED + sent * (1 - PREPARED)));
  if (status >= 400) {
    throw new Error(typeof body === "object" && body !== null && "error" in body ? String((body as { error: unknown }).error) : `It could not be saved (${status}).`);
  }
  return body as Uploaded;
}

export const imageUrl = (id: string, size: "display" | "thumb" = "display"): string => (size === "thumb" ? `/api/images/${id}/thumb` : `/api/images/${id}`);
