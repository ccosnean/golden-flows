import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import {
  type Bundle,
  canonicalJson,
  type Flow,
  flowId,
  formatProblem,
  type Read,
  readBundle,
  readFlow,
} from "@golden-flows/core";
import { StoreError } from "./store.ts";

const MB = 1024 * 1024;
/** A recording of a pull request comes from code nobody has looked at yet. */
const MOST_FILES = 200_000;
const LARGEST_DOCUMENT = 5 * MB;

export interface RecordedFlow {
  /** The folder it is in. */
  readonly folder: string;
  readonly variant: string;
  readonly flow: Flow;
}

/** What an SDK wrote: a folder with `bundle.json` and a folder per flow. */
export interface Recording {
  readonly bundle: Bundle;
  readonly flows: readonly RecordedFlow[];
}

export type RecordingResult =
  | { readonly ok: true; readonly recording: Recording }
  | { readonly ok: false; readonly problems: readonly string[] };

/** Reads and checks a whole recording, and names everything that is wrong with it at once. */
export async function readRecording(root: string): Promise<RecordingResult> {
  let files: string[];
  try {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    files = entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
      .sort();
  } catch {
    throw new StoreError(`There is no recording at ${root}. Record the flows first.`);
  }

  if (files.length > MOST_FILES) {
    return { ok: false, problems: [`it has ${files.length} files, and ${MOST_FILES} is the most`] };
  }

  const problems: string[] = [];
  const read = async <T>(
    file: string,
    reader: (document: unknown) => Read<T>,
  ): Promise<T | undefined> => {
    let document: unknown;
    if ((await stat(join(root, file))).size > LARGEST_DOCUMENT) {
      problems.push(`${file} is larger than ${LARGEST_DOCUMENT / MB} MB`);
      return undefined;
    }
    try {
      document = JSON.parse(await readFile(join(root, file), "utf8"));
    } catch {
      problems.push(`${file} is not JSON`);
      return undefined;
    }
    const result = reader(document);
    if (result.ok) return result.value;
    problems.push(...result.problems.map((problem) => `${file} ${formatProblem(problem)}`));
    return undefined;
  };

  let bundle: Bundle | undefined;
  if (files.includes("bundle.json")) bundle = await read("bundle.json", readBundle);
  else problems.push("bundle.json is missing");

  const flows: RecordedFlow[] = [];
  for (const file of files.filter((name) => name.endsWith("/flow.json"))) {
    const flow = await read(file, readFlow);
    if (flow === undefined) continue;
    const place = file.slice(0, -"/flow.json".length);
    const expected = flow.variant === undefined ? flowId(flow) : `${flowId(flow)}/${flow.variant}`;
    if (place !== expected) problems.push(`${place} holds the flow ${expected}`);
    if (flow.variant !== undefined && bundle && !Object.hasOwn(bundle.variants, flow.variant)) {
      problems.push(`${file}: "${flow.variant}" is not a variant in bundle.json`);
    }
    problems.push(...pictureProblems(place, flow, files));
    flows.push({
      folder: join(root, place),
      flow,
      variant: flow.variant ?? bundle?.defaultVariant ?? "",
    });
  }
  if (flows.length === 0 && problems.length === 0) problems.push("it has no flows");
  if (problems.length > 0 || bundle === undefined) return { ok: false, problems };
  return { ok: true, recording: { bundle, flows } };
}

/** Recordings of one project that were made in parts, as one. */
export function joinRecordings(parts: readonly Recording[]): Recording {
  const [first, ...rest] = parts;
  if (first === undefined) throw new StoreError("There is no recording. Record the flows first.");
  const flows = [...first.flows];
  const seen = new Set(flows.map(nameOf));
  for (const { bundle, flows: more } of rest) {
    if (canonicalJson(bundle) !== canonicalJson(first.bundle)) {
      throw new StoreError(
        "The parts were not recorded the same way: their bundle.json differ. Record all of them " +
          "with the same tools, on the same kind of computer.",
      );
    }
    for (const flow of more) {
      if (seen.has(nameOf(flow))) {
        throw new StoreError(`${nameOf(flow)} is in two parts. Each flow belongs in one.`);
      }
      seen.add(nameOf(flow));
      flows.push(flow);
    }
  }
  return { bundle: first.bundle, flows };
}

const nameOf = ({ flow, variant }: RecordedFlow): string => `${flowId(flow)}, ${variant}`;

function pictureProblems(place: string, flow: Flow, files: readonly string[]): string[] {
  const inPlace = files
    .filter(
      (file) =>
        file.startsWith(`${place}/`) && /^[^/]+\.(png|webp)$/.test(file.slice(place.length + 1)),
    )
    .map((file) => file.slice(place.length + 1));
  const listed = new Set(flow.steps.map((step) => step.image));
  return [
    ...[...listed]
      .filter((image) => !inPlace.includes(image))
      .map((image) => `${place}/${image} is missing`),
    ...inPlace
      .filter((image) => !listed.has(image))
      .map((image) => `${place}/${image} belongs to no step`),
  ];
}
