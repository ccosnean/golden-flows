import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  type Build,
  type Case,
  canonicalJson,
  changesBetween,
  countChanges,
  type Flow,
  flowId,
  type Index,
  isWorthShowing,
  type JudgeSettings,
  judge,
  type Line,
  makeLine,
  orderBuilds,
  type Pull,
  type Pulls,
  paths,
  pullLine,
  type Ref,
  type Report,
  readBuild,
  readHistory,
  readRef,
  readReport,
  readUnstable,
  type StoredBuild,
  type Unstable,
} from "@goldenflows/core";
import {
  putFlow,
  putObject,
  putPicture,
  readDocument,
  readStoredFlow,
  type StoredPicture,
  sha256,
  toBytes,
} from "./documents.ts";
import type { Recording } from "./recording.ts";
import { type Store, StoreError } from "./store.ts";

/** Files read or written at the same time. */
const AT_ONCE = 32;

/** What a build says besides what the recording holds. */
export type BuildFacts = Pick<
  Build,
  "project" | "created" | "commit" | "ancestors" | "draft" | "pull" | "run" | "madeBy"
> & {
  /** Whether every flow was recorded. Only whoever ran the whole suite knows. */
  readonly complete: boolean;
};

/** Stores the flows and pictures of a recording. Nobody sees them until a build names them. */
export async function buildRecording(
  store: Store,
  recording: Recording,
  facts: BuildFacts,
): Promise<Build> {
  const { bundle } = recording;
  const { complete, ...about } = facts;
  const flows: Build["flows"] = {};
  await inTurns(recording.flows, async ({ flow, folder, variant }) => {
    const pictures = new Map<string, StoredPicture>();
    for (const { image } of flow.steps) {
      if (pictures.has(image)) continue;
      const content = await readFile(join(folder, image));
      pictures.set(image, await putPicture(store, `${flowId(flow)}/${image}`, content));
    }
    const document = await putFlow(store, flow, pictures);
    const id = flowId(flow);
    flows[id] = { ...flows[id], [variant]: document };
  });
  const recorded = [...new Set(recording.flows.map(({ variant }) => variant))].sort();
  return {
    schema: 2,
    ...about,
    sdk: bundle.sdk,
    renderer: bundle.renderer,
    ...(bundle.axes && { axes: bundle.axes }),
    variants: bundle.variants,
    defaultVariant: bundle.defaultVariant,
    // Without a flow it says that there is none, in every variant.
    coverage: (recorded.length > 0 ? recorded : Object.keys(bundle.variants)).map((variant) => ({
      variant,
      complete,
    })),
    flows,
  };
}

/** Stores a build and returns it with its id. A `preview` is one of a pull request. */
export async function putBuild(
  store: Store,
  build: Build,
  { preview = false }: { readonly preview?: boolean } = {},
): Promise<StoredBuild> {
  const checked = readBuild(build);
  if (!checked.ok) {
    throw new Error(`The build is wrong: ${JSON.stringify(checked.problems)}`);
  }
  const content = canonicalJson(build);
  const id = sha256(content);
  const { sha } = build.commit;
  await putObject(store, preview ? paths.preview(sha, id) : paths.build(sha, id), toBytes(content));
  return { id, build };
}

/** A ref as it is written: people read these. */
export const refBytes = (ref: Ref): Uint8Array => toBytes(`${JSON.stringify(ref, null, 2)}\n`);

export async function putRef(store: Store, path: string, ref: Ref): Promise<void> {
  await store.write(path, refBytes(ref));
}

export function mainRef(store: Store): Promise<Ref | undefined> {
  return readDocument(store, paths.main, readRef);
}

export const releaseRefs = (store: Store): Promise<Ref[]> => refsIn(store, paths.releases);
export const pullRefs = (store: Store): Promise<Ref[]> => refsIn(store, paths.pulls);

async function refsIn(store: Store, prefix: string): Promise<Ref[]> {
  const files = await store.list(prefix);
  const refs = await mapInTurns(files, (file) => readDocument(store, file, readRef));
  return refs.filter((ref) => ref !== undefined);
}

/** The commits the store has a build of. */
export async function builtCommits(store: Store): Promise<Set<string>> {
  const files = await store.list(paths.builds);
  return new Set(files.map((file) => file.split("/")[1] ?? ""));
}

/** The builds of the main line, oldest first, and the ones that are no longer on it. */
export async function mainBuilds(
  store: Store,
): Promise<{ line: StoredBuild[]; outside: StoredBuild[] }> {
  const main = await mainRef(store);
  if (main === undefined) return { line: [], outside: [] };
  const files = await store.list(paths.builds);
  const builds = await mapInTurns(files, async (file): Promise<StoredBuild> => {
    const build = await readDocument(store, file, readBuild);
    if (build === undefined) throw new StoreError(`${file} disappeared while it was read.`);
    return { id: idOf(file), build };
  });
  return orderBuilds(builds, main.commit);
}

export interface LineOptions {
  readonly project: Index["project"];
  /** Work that isn't committed, shown after the newest build. */
  readonly draft?: StoredBuild;
}

/** Computes the main line from what the store holds. Undefined when nothing was recorded yet. */
export async function computeMain(
  store: Store,
  { project, draft }: LineOptions,
): Promise<
  | (Line & {
      /** How many builds are no longer on the line. */
      readonly outside: number;
      /** The pull requests that were merged into it. */
      readonly merged: ReadonlySet<number>;
    })
  | undefined
> {
  const { line, outside } = await mainBuilds(store);
  const builds = draft === undefined ? line : [...line, draft];
  if (builds.length === 0) return undefined;
  const made = await lineOf(store, "main", project, builds, await flowsOf(store, builds));
  const merged = new Set(line.flatMap(({ build }) => build.pull?.number ?? []));
  return { ...made, outside: outside.length, merged };
}

/** Computes the main line and writes it. Undefined when nothing was recorded yet. */
export async function updateMain(
  store: Store,
  project: Index["project"],
): ReturnType<typeof computeMain> {
  let made: Awaited<ReturnType<typeof computeMain>>;
  await store.update(paths.index("main"), async () => {
    made = await computeMain(store, { project });
    return made && writeDocuments(store, made);
  });
  return made;
}

export interface Judged {
  readonly line: Line;
  readonly changes: Pull["changes"];
  readonly report: Report;
}

/**
 * Computes the line of a pull request: the main build it is compared with, then its own newest one.
 */
export async function computePull(
  store: Store,
  {
    project,
    ref,
    settings = {},
  }: {
    readonly project: Index["project"];
    readonly ref: Ref;
    readonly settings?: JudgeSettings;
  },
): Promise<Judged> {
  const { name, commit, build = "", baseline = "" } = ref;
  const bases = await store.list(paths.builds);
  const base =
    bases.find((file) => file.endsWith(`/${baseline}.json`)) ?? paths.build("<commit>", baseline);
  const read = async (file: string): Promise<StoredBuild> => {
    const found = file.includes("<") ? undefined : await readDocument(store, file, readBuild);
    if (found === undefined) {
      throw new StoreError(`${file} is missing, which pull request ${name} needs. Build it again.`);
    }
    return { id: idOf(file), build: found };
  };
  const [before, after] = await Promise.all([read(base), read(paths.preview(commit, build))]);
  const pull = Number(name);
  const unstable = await readDocument(store, paths.unstable, readUnstable);
  return judgeBuilds(store, {
    project,
    pull,
    before,
    after,
    scope: ref.scope,
    files: ref.files ?? [],
    settings,
    unstable: unstable?.flows ?? [],
  });
}

export interface JudgeOptions
  extends Pick<Case, "pull" | "scope" | "files" | "settings" | "unstable"> {
  readonly project: Index["project"];
  readonly before: StoredBuild;
  readonly after: StoredBuild;
}

/** Compares two builds and holds the difference against what was said about it. */
export async function judgeBuilds(
  store: Store,
  { project, before, after, ...about }: JudgeOptions,
): Promise<Judged> {
  const builds = [before, after];
  const document = await flowsOf(store, builds);
  const line = await lineOf(store, pullLine(about.pull ?? 1), project, builds, document);
  const differences = await changesBetween(line.index, 0, 1, async (id) => {
    const history = readHistory(JSON.parse(line.documents.get(id) ?? "null"));
    if (!history.ok) throw new Error(`The history ${id} was made wrong.`);
    return history.value;
  });
  const report = judge({
    ...about,
    before: before.build,
    after: after.build,
    differences,
    document,
  });
  const unexpected = report.flows.filter((flow) => flow.judgement === "unexpected").length;
  return {
    line,
    changes: { ...countChanges(differences), ...(report.scope && { unexpected }) },
    report,
  };
}

export async function putReport(store: Store, pull: number, report: Report): Promise<void> {
  await store.write(paths.report(pull), toBytes(canonicalJson(report)));
}

/** Remembers which flows differ by themselves, so reports can set them apart. */
export async function putUnstable(store: Store, unstable: Unstable): Promise<void> {
  await store.write(paths.unstable, toBytes(`${JSON.stringify(unstable, null, 2)}\n`));
}

/** Writes the list of pull requests from their refs, without those that change nothing anybody would see. */
export async function writePullList(store: Store): Promise<void> {
  await store.update(paths.pullList, () => pullList(store));
}

async function pullList(store: Store): Promise<Uint8Array> {
  const refs = await mapInTurns(await pullRefs(store), async (ref) => {
    const report = await readDocument(store, paths.report(Number(ref.name)), readReport);
    // An old one has no report, so nobody knows.
    return report === undefined || isWorthShowing(report) ? [ref] : [];
  });
  const pulls = refs.flat().map(
    ({ name, title, state = "open", author, url, updated, changes }): Pull => ({
      number: Number(name),
      title: title ?? `Pull request ${name}`,
      state,
      ...(author !== undefined && { author }),
      ...(url !== undefined && { url }),
      updated,
      changes: changes ?? { changed: 0, new: 0, removed: 0 },
    }),
  );
  pulls.sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated) || b.number - a.number);
  const list: Pulls = { schema: 2, pulls };
  return toBytes(canonicalJson(list));
}

const idOf = (file: string): string => file.slice(file.lastIndexOf("/") + 1, -".json".length);

/** Reads every flow of some builds. */
async function flowsOf(
  store: Store,
  builds: readonly StoredBuild[],
): Promise<(id: string) => Flow> {
  const ids = new Set(
    builds.flatMap(({ build }) => Object.values(build.flows).flatMap(Object.values<string>)),
  );
  const flows = new Map<string, Flow>();
  await inTurns([...ids], async (id) => {
    flows.set(id, await readStoredFlow(store, id));
  });
  return (id) => {
    const flow = flows.get(id);
    if (flow === undefined) throw new Error(`The flow document ${id} was not read.`);
    return flow;
  };
}

async function lineOf(
  store: Store,
  line: string,
  project: Index["project"],
  builds: readonly StoredBuild[],
  document: (id: string) => Flow,
): Promise<Line> {
  const releases = await releaseRefs(store);
  return makeLine({ project, line, builds, releases, document, sha256 });
}

/** Writes a computed line. The index comes last: replacing it is what publishes the rest. */
export async function writeLine(store: Store, line: Line): Promise<void> {
  await store.write(paths.index(line.index.line), await writeDocuments(store, line));
}

/** Writes what the index of a line refers to, and returns that. */
async function writeDocuments(store: Store, { documents, index }: Line): Promise<Uint8Array> {
  await inTurns([...documents], ([id, content]) =>
    putObject(store, paths.document(id), toBytes(content)),
  );
  return toBytes(canonicalJson(index));
}

async function inTurns<T>(items: readonly T[], work: (item: T) => Promise<unknown>): Promise<void> {
  await mapInTurns(items, work);
}

/** Runs `work` for every item, a limited number at a time, and keeps the order of the results. */
export async function mapInTurns<T, R>(
  items: readonly T[],
  work: (item: T) => Promise<R>,
  atOnce = AT_ONCE,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const waiting = items.entries();
  const worker = async (): Promise<void> => {
    for (const [index, item] of waiting) results[index] = await work(item);
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return results;
}
