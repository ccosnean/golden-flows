// Reads what the demo recorded, so every picture on the page is one that the tool made.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

export const store = join(
  dirname(fileURLToPath(import.meta.resolve("@golden-flows/flutter-demo/package.json"))),
  ".golden-flows-store",
);

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Step {
  readonly name: string;
  readonly image: string;
  readonly picture: { readonly width: number; readonly height: number };
  readonly action?: { readonly text: string; readonly hotspot?: Box };
}
interface Index {
  readonly flows: readonly {
    readonly id: string;
    readonly variants: Record<string, { readonly document: string }>;
  }[];
}
export interface Report {
  readonly scope: { readonly patterns: readonly { pattern: string; reason: string }[] };
  readonly flows: readonly { id: string; title: string; status: string; judgement: string }[];
}

const read = <T>(path: string): T => {
  try {
    return JSON.parse(readFileSync(join(store, path), "utf8")) as T;
  } catch {
    throw new Error(`The demo has no ${path}. Record it first: pnpm demo`);
  }
};

/** The screens of a flow, on a line such as main or pull-17. */
export function stepsOf(flow: string, variant = "default", line = "main"): readonly Step[] {
  const found = read<Index>(`index/${line}.json`).flows.find(({ id }) => id === flow);
  const document = found?.variants[variant]?.document;
  if (document === undefined) throw new Error(`${line} has no ${flow} in ${variant}.`);
  return read<{ steps: readonly Step[] }>(`objects/${document}.json`).steps;
}

export function stepOf(flow: string, name: string, variant?: string, line?: string): Step {
  const step = stepsOf(flow, variant, line).find((one) => one.name === name);
  if (step === undefined) throw new Error(`${flow} has no step ${name}.`);
  return step;
}

export const reportOf = (pull: number): Report => read(`index/pull-${pull}-report.json`);

export const pictureOf = ({ image }: Step): string => join(store, "objects", image);

const pixelsOf = (step: Step): PNG => PNG.sync.read(readFileSync(pictureOf(step)));

/** The smallest box around everything that differs, with some room around it. */
export function differenceOf(before: Step, after: Step): Box {
  const [a, b] = [pixelsOf(before), pixelsOf(after)];
  if (a.width !== b.width || a.height !== b.height) throw new Error("The sizes differ.");
  let [left, top, right, bottom] = [a.width, a.height, -1, -1];
  for (let at = 0; at < a.data.length; at += 4) {
    if (a.data.readUInt32BE(at) === b.data.readUInt32BE(at)) continue;
    const x = (at / 4) % a.width;
    const y = Math.floor(at / 4 / a.width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) throw new Error(`${before.name} looks the same before and after.`);
  const room = 6;
  return {
    x: left - room,
    y: top - room,
    width: right - left + 2 * room,
    height: bottom - top + 2 * room,
  };
}
