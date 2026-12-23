// Compares pictures away from the page, so scrolling stays smooth.
import { comparePixels, type Pixels } from "@golden-flows/core";
import type { Answer, Question } from "./difference.ts";

/** What differs, in the colour of `--color-change`. */
const CHANGED = [229, 0, 125, 255] as const;

addEventListener("message", async ({ data }: MessageEvent<Question>) => {
  const { id, before, after, paint } = data;
  try {
    const { width, height, changed, mask, areas } = comparePixels(
      ...(await Promise.all([pixelsOf(before), pixelsOf(after)])),
    );
    const difference = { share: changed / (width * height), areas };
    if (!paint) return answer({ id, difference });
    const picture = new ImageData(width, height);
    for (const [at, differs] of mask.entries()) if (differs) picture.data.set(CHANGED, at * 4);
    const painted = await createImageBitmap(picture);
    answer({ id, difference, painted }, [painted]);
  } catch (error) {
    answer({ id, error: String(error) });
  }
});

const answer = (message: Answer, transfer: Transferable[] = []): void =>
  postMessage(message, { transfer });

async function pixelsOf(address: string): Promise<Pixels> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${response.status}`);
  const picture = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
  const { width, height } = picture;
  const canvas = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  if (canvas === null) throw new Error("This browser can't read pictures.");
  canvas.drawImage(picture, 0, 0);
  picture.close();
  return canvas.getImageData(0, 0, width, height);
}
