import { createHash } from "node:crypto";
import type { Picture } from "@golden-flows/core";
import { PNG } from "pngjs";
import { StoreError } from "./store.ts";

const LARGEST_FILE = 20 * 1024 * 1024;
const MOST_PIXELS = 50e6;

const isWebp = (content: Uint8Array): boolean =>
  Buffer.from(content.subarray(0, 4)).toString("latin1") === "RIFF" &&
  Buffer.from(content.subarray(8, 12)).toString("latin1") === "WEBP";

/**
 * The size of a PNG and the SHA-256 of what it shows (8-bit RGBA, row by row). WebP isn't decoded:
 * such pictures are the same only when their files are.
 */
export function measurePicture(name: string, content: Uint8Array): Picture | undefined {
  if (content.byteLength > LARGEST_FILE) {
    throw new StoreError(`${name} is larger than ${LARGEST_FILE / 1024 / 1024} MB.`);
  }
  if (name.endsWith(".webp")) {
    if (!isWebp(content)) throw new StoreError(`${name} is not a WebP picture. Record it again.`);
    return undefined;
  }
  // Before it is unpacked: a small file can hold a picture that fills the memory.
  const header = new DataView(content.buffer, content.byteOffset, content.byteLength);
  if (content.byteLength > 24 && header.getUint32(16) * header.getUint32(20) > MOST_PIXELS) {
    throw new StoreError(`${name} has more than ${MOST_PIXELS / 1e6} million pixels.`);
  }
  let png: PNG;
  try {
    png = PNG.sync.read(Buffer.from(content.buffer, content.byteOffset, content.byteLength));
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new StoreError(`${name} is not a PNG that can be read (${why}). Record it again.`);
  }
  const pixels = createHash("sha256").update(png.data).digest("hex");
  return { width: png.width, height: png.height, pixels };
}
