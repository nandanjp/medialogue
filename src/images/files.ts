import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { imagesDir } from "../config.ts";

/**
 * The only code that touches image bytes (ADR-0010). Moving to object storage
 * means replacing this file and nothing else. Every id that reaches here came
 * out of the database as a uuid, so no path is built from what a request spelled.
 */
export type Size = "display" | "thumb";

const userDir = (userId: string) => join(imagesDir(), userId);
const path = (userId: string, imageId: string, size: Size) => join(userDir(userId), size === "display" ? `${imageId}.jpg` : `${imageId}.thumb.jpg`);

/**
 * Each file is written under a temporary name and renamed into place, so a
 * reader never finds half a picture. The thumbnail goes last: a crash leaves at
 * worst a display file no row names.
 */
export async function saveImage(userId: string, imageId: string, display: Uint8Array, thumb: Uint8Array): Promise<void> {
  await mkdir(userDir(userId), { recursive: true });
  for (const [size, bytes] of [["display", display], ["thumb", thumb]] as const) {
    const final = path(userId, imageId, size);
    await writeFile(`${final}.tmp`, bytes);
    await rename(`${final}.tmp`, final);
  }
}

export const readImage = (userId: string, imageId: string, size: Size): Promise<Buffer> => readFile(path(userId, imageId, size));

export async function removeImage(userId: string, imageId: string): Promise<void> {
  await rm(path(userId, imageId, "display"), { force: true });
  await rm(path(userId, imageId, "thumb"), { force: true });
}

/** Every picture a person uploaded, when their account goes. */
export const removeUserImages = (userId: string): Promise<void> => rm(userDir(userId), { recursive: true, force: true });
