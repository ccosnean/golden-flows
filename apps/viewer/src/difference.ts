import type { Area } from "@golden-flows/core";
import { useEffect, useState } from "react";
import { pictureAddress } from "./data.ts";

export interface Difference {
  /** How much of the picture differs, from 0 to 1. */
  readonly share: number;
  /** Where. */
  readonly areas: readonly Area[];
}

export interface Question {
  readonly id: number;
  readonly before: string;
  readonly after: string;
  /** Whether a picture of what differs is wanted as well. */
  readonly paint: boolean;
}

export type Answer = { readonly id: number } & (
  | { readonly difference: Difference; readonly painted?: ImageBitmap }
  | { readonly error: string }
);

type Found = Extract<Answer, { difference: Difference }>;

let worker: Worker | undefined;
let asked = 0;
const waiting = new Map<number, { done: (found: Found) => void; failed: (error: Error) => void }>();

function ask(before: string, after: string, paint: boolean): Promise<Found> {
  if (worker === undefined) {
    worker = new Worker(new URL("./difference.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }: MessageEvent<Answer>) => {
      const asker = waiting.get(data.id);
      waiting.delete(data.id);
      if ("error" in data) asker?.failed(new Error(data.error));
      else asker?.done(data);
    });
  }
  const question: Question = {
    id: ++asked,
    before: pictureAddress(before),
    after: pictureAddress(after),
    paint,
  };
  return new Promise((done, failed) => {
    waiting.set(question.id, { done, failed });
    worker?.postMessage(question);
  });
}

const known = new Map<string, Promise<Difference>>();

/** What differs between two pictures. Pictures never change, so it is computed once. */
function differenceOf(before: string, after: string): Promise<Difference> {
  const key = `${before} ${after}`;
  const found = known.get(key) ?? ask(before, after, false).then(({ difference }) => difference);
  known.set(key, found);
  found.catch(() => known.delete(key));
  return found;
}

export interface Pair {
  readonly before: string;
  readonly after: string;
}

/** What differs, once it is known. Nothing is computed while `wanted` is false. */
export function useDifference(
  { before, after }: Pair,
  wanted: boolean,
): Difference | "failed" | undefined {
  const [found, setFound] = useState<{ key: string; difference: Difference | "failed" }>();
  const key = `${before} ${after}`;
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    differenceOf(before, after).then(
      (difference) => current && setFound({ key, difference }),
      () => current && setFound({ key, difference: "failed" }),
    );
    return () => {
      current = false;
    };
  }, [before, after, key, wanted]);
  return found?.key === key ? found.difference : undefined;
}

/** Paints what differs onto a canvas that lies over the picture. */
export async function paintDifference(
  { before, after }: Pair,
  canvas: HTMLCanvasElement,
): Promise<void> {
  const { painted } = await ask(before, after, true);
  if (painted === undefined) return;
  canvas.width = painted.width;
  canvas.height = painted.height;
  canvas.getContext("2d")?.drawImage(painted, 0, 0);
  painted.close();
}
