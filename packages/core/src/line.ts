import { journeyKey, picturesKey } from "./changes.ts";
import type { Build } from "./generated/build.ts";
import type { Flow } from "./generated/flow.ts";
import type { Entry, History } from "./generated/history.ts";
import type { Flow as FlowSummary, Index, Summary, Version } from "./generated/index.ts";
import type { Ref } from "./generated/ref.ts";
import type { Search } from "./generated/search.ts";
import { canonicalJson } from "./json.ts";

export interface StoredBuild {
  /** SHA-256 of its document. */
  readonly id: string;
  readonly build: Build;
}

/** How many screens a list shows of a flow. */
const COVER = 6;

const isComplete = (build: Build): boolean => build.coverage.every((part) => part.complete);

/** The build that counts when a commit was recorded more than once: the latest complete one. */
export function bestBuild(builds: readonly StoredBuild[]): StoredBuild | undefined {
  return builds.toSorted(
    (a, b) =>
      Number(isComplete(b.build)) - Number(isComplete(a.build)) ||
      Date.parse(b.build.created) - Date.parse(a.build.created) ||
      (a.id < b.id ? -1 : 1),
  )[0];
}

/**
 * The builds of a line, oldest first: from the build at `head` back along first parents. The order
 * comes from the commits, so it doesn't matter when each build arrived.
 */
export function orderBuilds(
  builds: Iterable<StoredBuild>,
  head: string,
): { line: StoredBuild[]; outside: StoredBuild[] } {
  const byCommit = Map.groupBy(builds, ({ build }) => build.commit.sha);
  const line: StoredBuild[] = [];
  let commit: string | undefined = head;
  while (commit !== undefined) {
    const best = bestBuild(byCommit.get(commit) ?? []);
    byCommit.delete(commit);
    if (best === undefined) break;
    line.unshift(best);
    commit = best.build.ancestors.find((ancestor) => byCommit.has(ancestor));
  }
  return { line, outside: [...byCommit.values()].flat() };
}

/** The newest build of a line that `commit` contains: the one a release at that commit shipped. */
export function buildAtOrBefore(
  line: readonly StoredBuild[],
  commit: string,
): StoredBuild | undefined {
  for (const [position, stored] of line.entries()) {
    if (stored.build.commit.sha === commit) return stored;
    if (stored.build.ancestors.includes(commit)) {
      const before = line[position - 1];
      const reached =
        before === undefined ? -1 : stored.build.ancestors.indexOf(before.build.commit.sha);
      // Ancestors can go back further than the build before this one.
      if (reached < 0 || stored.build.ancestors.indexOf(commit) < reached) return before;
    }
  }
  return undefined;
}

export interface LineInput {
  readonly project: Index["project"];
  /** `main`, or `pull-<number>`. */
  readonly line: string;
  /** Oldest first, at least one. */
  readonly builds: readonly StoredBuild[];
  readonly releases?: readonly Ref[];
  /** The flow document with this SHA-256. */
  readonly document: (sha256: string) => Flow;
  readonly sha256: (text: string) => string;
}

export interface Line {
  readonly index: Index;
  /** The histories and the search data it names: SHA-256 → content. */
  readonly documents: ReadonlyMap<string, string>;
}

interface Track {
  readonly entries: Entry[];
  /** The newest document, kept when the flow is removed. */
  document: string;
  flow: Flow;
  family: string;
}

/**
 * Computes what the viewer reads from the builds of a line.
 *
 * A flow gets an entry only when a person can tell the difference: another title, start, step,
 * action or picture. Anything else that changes is shown on the entry it repeats.
 */
export function makeLine(input: LineInput): Line {
  const newest = input.builds.at(-1)?.build;
  if (newest === undefined) throw new Error("A line needs at least one build.");

  const tracks = followFlows(input);
  const documents = new Map<string, string>();
  const keep = (document: History | Search): string => {
    const content = canonicalJson(document);
    const id = input.sha256(content);
    documents.set(id, content);
    return id;
  };

  const flows: FlowSummary[] = [];
  const search: Search = { schema: 2, flows: {} };
  for (const id of [...tracks.keys()].sort()) {
    // Only the variants the project has now: an older one can mean another screen by the same name.
    const variants = new Map(
      [...(tracks.get(id) ?? [])].filter(([variant]) => Object.hasOwn(newest.variants, variant)),
    );
    const main = variants.get(newest.defaultVariant) ?? variants.values().next().value;
    if (main === undefined) continue;
    const summaries: Record<string, Summary> = {};
    for (const [variant, track] of variants) {
      const history: History = { schema: 2, id, variant, entries: track.entries };
      summaries[variant] = {
        document: track.document,
        history: keep(history),
        versions: track.entries.map((entry) => entry.version),
        steps: track.flow.steps.length,
        problems: track.flow.steps.filter((step) => step.problem !== undefined).length,
        cover: track.flow.steps.slice(0, COVER).map((step) => step.image),
      };
    }
    const { title, kind, flags, conditions, tags } = main.flow;
    const removed = [...variants.values()].every(isRemoved);
    flows.push({
      id,
      title,
      kind,
      ...(flags && Object.keys(flags).length > 0 && { flags }),
      ...(conditions && Object.keys(conditions).length > 0 && { conditions }),
      ...(tags && tags.length > 0 && { tags }),
      ...(removed && { removed }),
      variants: summaries,
    });
    search.flows[id] = wordsOf(main.flow);
  }

  const index: Index = {
    schema: 2,
    project: input.project,
    line: input.line,
    updated: newest.created,
    ...(newest.axes && { axes: newest.axes }),
    variants: newest.variants,
    defaultVariant: newest.defaultVariant,
    versions: makeVersions(input),
    search: keep(search),
    flows,
  };
  return { index, documents };
}

const isRemoved = (track: Track): boolean => track.entries.at(-1)?.removed === true;

function followFlows(input: LineInput): Map<string, Map<string, Track>> {
  const tracks = new Map<string, Map<string, Track>>();
  for (const [version, { build }] of input.builds.entries()) {
    for (const [id, recorded] of Object.entries(build.flows)) {
      for (const [variant, document] of Object.entries(recorded)) {
        const known = tracks.get(id)?.get(variant);
        if (known?.document === document && !isRemoved(known)) {
          known.family = build.renderer.family;
          continue;
        }
        const flow = input.document(document);
        const track = known ?? takeRenamed(tracks, build, flow, variant);
        const { family } = build.renderer;
        if (track === undefined) {
          const created = { entries: [{ version, document }], document, flow, family };
          tracks.set(id, (tracks.get(id) ?? new Map()).set(variant, created));
          continue;
        }
        tracks.set(id, (tracks.get(id) ?? new Map()).set(variant, track));
        const last = track.entries.at(-1);
        if (isRemoved(track) || last === undefined || looksDifferent(track, flow, family)) {
          track.entries.push({ version, document });
        } else {
          last.document = document;
        }
        Object.assign(track, { document, flow, family });
      }
    }
    markRemoved(tracks, build, version);
  }
  return tracks;
}

/** Pictures of two renderers always differ, so across them only the rest counts. */
function looksDifferent(track: Track, flow: Flow, family: string): boolean {
  if (journeyKey(track.flow) !== journeyKey(flow)) return true;
  return track.family === family && picturesKey(track.flow) !== picturesKey(flow);
}

/** The history a renamed flow had under its old address, which then no longer has it. */
function takeRenamed(
  tracks: Map<string, Map<string, Track>>,
  build: Build,
  flow: Flow,
  variant: string,
): Track | undefined {
  for (const old of flow.renamedFrom ?? []) {
    const variants = tracks.get(old);
    const track = variants?.get(variant);
    if (variants === undefined || track === undefined || Object.hasOwn(build.flows, old)) continue;
    variants.delete(variant);
    if (variants.size === 0) tracks.delete(old);
    return track;
  }
  return undefined;
}

/** A missing flow was removed only when the build recorded every flow of the variant. */
function markRemoved(tracks: Map<string, Map<string, Track>>, build: Build, version: number): void {
  const complete = new Set(
    build.coverage.filter((part) => part.complete).map((part) => part.variant),
  );
  for (const [id, variants] of tracks) {
    for (const [variant, track] of variants) {
      if (!complete.has(variant) || isRemoved(track)) continue;
      if (build.flows[id]?.[variant] === undefined) track.entries.push({ version, removed: true });
    }
  }
}

function wordsOf(flow: Flow): Search["flows"][string] {
  return {
    ...(flow.entry !== undefined && { entry: flow.entry }),
    ...(flow.outcome !== undefined && { outcome: flow.outcome }),
    steps: flow.steps.map((step) => ({
      name: step.name,
      ...(step.action !== undefined && { action: step.action.text }),
      ...(step.note !== undefined && { note: step.note }),
      ...(step.problem !== undefined && { problem: step.problem.text }),
    })),
  };
}

function makeVersions({ builds, releases = [], project }: LineInput): Version[] {
  const shipped = new Map<string, Ref[]>();
  for (const release of releases) {
    const build = buildAtOrBefore(builds, release.commit)?.id ?? release.build;
    if (build !== undefined) shipped.set(build, [...(shipped.get(build) ?? []), release]);
  }
  const live = builds.findLast(({ id }) => shipped.get(id)?.some((release) => release.live))?.id;
  return builds.map(({ id, build }) => {
    const shippedBy = shipped.get(id) ?? [];
    const tags = namesOf(shippedBy);
    // What customers have says more than what was only tried.
    const label = namesOf(shippedBy.filter((release) => release.live)).at(-1) ?? tags.at(-1);
    const { commit, pull, draft } = build;
    const url = pull?.url ?? commitUrl(project.url, commit.sha);
    return {
      build: id,
      commit: commit.sha,
      label: draft
        ? "Draft"
        : (label ?? (pull === undefined ? commit.sha.slice(0, 7) : `#${pull.number}`)),
      date: draft ? build.created : commit.date,
      ...summaryOf(build),
      ...(commit.author !== undefined && !draft && { author: commit.author }),
      ...(url !== undefined && !draft && { url }),
      ...(tags.length > 0 && { releases: tags }),
      ...(id === live && { live: true }),
      ...(draft && { draft }),
      renderer: build.renderer,
    };
  });
}

const byNumber = new Intl.Collator("en", { numeric: true });

/** From old to new: 3.5.10 comes after 3.5.9. */
const namesOf = (releases: readonly Ref[]): string[] =>
  releases.map((release) => release.name).sort(byNumber.compare);

function summaryOf(build: Build): { summary?: string } {
  if (build.draft) return { summary: "Not committed yet" };
  const summary = build.pull?.title ?? build.commit.message;
  return summary === undefined ? {} : { summary };
}

function commitUrl(project: string | undefined, sha: string): string | undefined {
  return project !== undefined && /^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(project)
    ? `${project}/commit/${sha}`
    : undefined;
}

/** The entry of a history that is shown at a version, or undefined when the flow isn't there. */
export function entryAt(history: History, version: number): Entry | undefined {
  const entry = history.entries.findLast((candidate) => candidate.version <= version);
  return entry?.removed === true ? undefined : entry;
}
