import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Build, compareFlows, type Report, type Step } from "@golden-flows/core";
import { readStoredFlow, type Store } from "@golden-flows/store";
import { PNG } from "pngjs";

/** Screens next to each other. More would be too small to see anything. */
const ACROSS = 4;
const GAP = 24;
const ENDING = ".sheet.png";

type Color = readonly [number, number, number];
const paper: Color = [232, 234, 237];
const missing: Color = [210, 213, 218];
const mark: Color = [217, 48, 37];

/**
 * Writes a picture for each flow that differs: the screens before in the first row, and the same ones
 * now below them, with a red frame around what is different. It is drawn as the flow looks in the
 * default variant, and on the narrowest screen too, where text gets cut off first, or in the variants
 * that were asked for. Flows that show nothing another one doesn't are left out.
 */
export async function writeSheets(
  store: Store,
  folder: string,
  report: Report,
  before: Build,
  after: Build,
  variants: readonly string[] = [],
): Promise<string[]> {
  await mkdir(folder, { recursive: true });
  // From the last time. They would show changes that are gone.
  for (const name of await readdir(folder)) {
    if (name.endsWith(ENDING)) await rm(join(folder, name));
  }
  const written: string[] = [];
  const drawn = report.flows
    .filter(({ sameAs }) => sameAs === undefined)
    .flatMap(({ id, variants: differing }) => {
      const wanted = variants.filter((variant) => differing.includes(variant));
      const chosen = variants.length > 0 ? wanted : worthDrawing(differing, after);
      return chosen.map((variant) => ({ id, variant }));
    });
  for (const { id, variant } of drawn) {
    const read = async (build: Build, name: string) => {
      const document = build.flows[name]?.[variant];
      return document === undefined ? undefined : readStoredFlow(store, document);
    };
    const now = await read(after, id);
    const names = [id, ...(now?.renamedFrom ?? [])];
    const old = names.find((name) => before.flows[name]?.[variant] !== undefined);
    const { steps } = compareFlows(old === undefined ? undefined : await read(before, old), now);
    const changed = steps.filter((step) => step.status !== "same" && step.status !== "notes");
    for (let start = 0; start < changed.length; start += ACROSS) {
      const part = changed.slice(start, start + ACROSS);
      const pairs = await Promise.all(
        part.map(async (step) => ({
          before: await picture(store, step.before),
          after: await picture(store, step.after),
        })),
      );
      const name = variant === after.defaultVariant ? "" : `.${variant}`;
      const number = changed.length > ACROSS ? `.${start / ACROSS + 1}` : "";
      const file = join(folder, `${id.replace("/", ".")}${name}${number}${ENDING}`);
      await writeFile(file, PNG.sync.write(sheet(pairs, old !== undefined, now !== undefined)));
      const shown = part.map(
        ({ number, after, before }) => `${number}. ${(after ?? before)?.name}`,
      );
      written.push(`${file}: ${shown.join(", ")}`);
    }
  }
  return written;
}

function worthDrawing(variants: readonly string[], { defaultVariant, variants: all }: Build) {
  const width = (variant: string): number => all[variant]?.width ?? Number.POSITIVE_INFINITY;
  // The default one comes first, so it is taken among those that are as narrow.
  const first = variants.includes(defaultVariant) ? defaultVariant : variants[0];
  if (first === undefined) return [];
  const narrowest = variants.reduce((best, one) => (width(one) < width(best) ? one : best), first);
  return [...new Set([first, narrowest])];
}

async function picture(store: Store, step: Step | undefined): Promise<PNG | undefined> {
  // WebP can't be read here.
  if (step === undefined || !step.image.endsWith(".png")) return undefined;
  const content = await store.read(`objects/${step.image}`);
  return content === undefined ? undefined : PNG.sync.read(Buffer.from(content));
}

interface Pair {
  readonly before: PNG | undefined;
  readonly after: PNG | undefined;
}

function sheet(pairs: readonly Pair[], hasBefore: boolean, hasAfter: boolean): PNG {
  const all = pairs.flatMap(({ before, after }) =>
    [before, after].filter((one) => one !== undefined),
  );
  const width = Math.max(1, ...all.map((one) => one.width));
  const height = Math.max(1, ...all.map((one) => one.height));
  const rows = Number(hasBefore) + Number(hasAfter);
  const made = new PNG({
    width: pairs.length * (width + GAP) + GAP,
    height: rows * (height + GAP) + GAP,
  });
  fill(made, 0, 0, made.width, made.height, paper);
  for (const [at, { before, after }] of pairs.entries()) {
    const left = GAP + at * (width + GAP);
    const place = (one: PNG | undefined, top: number): void => {
      if (one === undefined) fill(made, left, top, width, height, missing);
      else PNG.bitblt(one, made, 0, 0, one.width, one.height, left, top);
    };
    if (hasBefore) place(before, GAP);
    const second = hasBefore ? GAP + height + GAP : GAP;
    if (hasAfter) place(after, second);
    const area = before && after && different(before, after);
    if (area === undefined) continue;
    for (const top of [GAP, second])
      frame(made, left + area.x, top + area.y, area.width, area.height);
  }
  return made;
}

/** The smallest box around every pixel that differs. */
function different(before: PNG, after: PNG) {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  let [left, top, right, bottom] = [width, height, -1, -1];
  const pixel = (one: PNG, x: number, y: number): number =>
    x < one.width && y < one.height ? one.data.readUInt32BE((y * one.width + x) * 4) : -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixel(before, x, y) === pixel(after, x, y)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0
    ? undefined
    : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** A frame just outside an area. */
function frame(made: PNG, x: number, y: number, width: number, height: number): void {
  const thick = 3;
  const space = 4 + thick;
  const [left, top] = [x - space, y - space];
  const [across, down] = [width + 2 * space, height + 2 * space];
  fill(made, left, top, across, thick, mark);
  fill(made, left, top + down - thick, across, thick, mark);
  fill(made, left, top, thick, down, mark);
  fill(made, left + across - thick, top, thick, down, mark);
}

function fill(made: PNG, x: number, y: number, width: number, height: number, color: Color): void {
  for (let row = Math.max(0, y); row < Math.min(made.height, y + height); row++) {
    for (let column = Math.max(0, x); column < Math.min(made.width, x + width); column++) {
      made.data.set([...color, 255], (row * made.width + column) * 4);
    }
  }
}
