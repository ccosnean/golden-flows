import {
  isTold,
  isWorthShowing,
  nextScope,
  paths,
  type Ref,
  readRef,
  readReport,
  readScope,
} from "@goldenflows/core";
import {
  buildRecording,
  builtCommits,
  mainBuilds,
  mainRef,
  putBuild,
  putRef,
  readDocument,
  writePullList,
} from "@goldenflows/store";
import { checkClosed } from "../closed.ts";
import { Failure } from "../failure.ts";
import { Git, pullUrl } from "../git.ts";
import { branchOf, type Project } from "../project.ts";
import { publishPull } from "../publish.ts";
import {
  failedText,
  headline,
  intoDescription,
  reportText,
  withoutReport,
} from "../report_text.ts";
import { joinedRecording } from "./validate.ts";

export interface PullOptions {
  /** Its parts, when it was recorded in several. */
  readonly recordings: readonly string[];
  /** How many parts there should be. A missing one makes the build partial. */
  readonly shards?: number;
  readonly commit: string;
  readonly complete: boolean;
  readonly number: number;
  /** Both stay as they were when left out. */
  readonly title?: string;
  readonly url?: string;
  /** What its author wrote about it. It says which flows may change. */
  readonly description?: string;
}

/** Stores a recording as what a pull request would make of the product. */
export async function buildPull(project: Project, options: PullOptions): Promise<string> {
  const { store } = project;
  const { number } = options;
  const git = new Git(project.root);
  const { recording, missing } = await joinedRecording(options.recordings, options.shards);
  const complete = options.complete && missing === 0;
  const sha = await git.commit(options.commit);
  const { baseline, left } = await baselineOf(project, git, sha);
  const commit = await git.facts(sha);
  const known = await readDocument(store, paths.pull(number), readRef);
  const title = options.title ?? known?.title ?? commit.message;
  const url = options.url ?? known?.url ?? pullUrl(project.config.url, number);
  const created = new Date().toISOString();
  const made = await buildRecording(store, recording, {
    project: project.config.project,
    created,
    commit,
    ancestors: await git.ancestors(sha, await builtCommits(store)),
    complete,
    pull: { number, ...(title && { title }), ...(url && { url }) },
  });
  const { id } = await putBuild(store, made, { preview: true });
  const { description } = options;
  const scope = nextScope(known, description === undefined ? undefined : readScope(description));
  const files = (await git.changedFiles(left, sha)).filter((file) => isTold(file, project.config));
  const ref: Ref = {
    schema: 2,
    type: "pull",
    name: `${number}`,
    commit: sha,
    build: id,
    baseline,
    state: "open",
    ...(title && { title }),
    ...(commit.author && { author: commit.author }),
    ...(url && { url }),
    ...(scope && { scope }),
    ...(files.length > 0 && { files }),
    // When it was last pushed, not when that was recorded.
    updated: commit.date,
  };
  const report = await publishPull(project, ref);
  await checkClosed(project);
  return `Built pull request ${number}. ${headline(report)}.`;
}

/** Reads what the author of a pull request wrote again, and judges what is recorded already. */
export async function describePull(
  project: Project,
  number: number,
  { title, description }: { readonly title?: string; readonly description: string },
): Promise<string> {
  const known = await readDocument(project.store, paths.pull(number), readRef);
  if (known === undefined) return `Pull request ${number} wasn't recorded yet.`;
  if (known.state !== "open") return `Pull request ${number} is ${known.state}.`;
  const scope = nextScope(known, readScope(description));
  const report = await publishPull(project, {
    ...known,
    ...(title && { title }),
    ...(scope && { scope }),
  });
  return `Read pull request ${number} again. ${headline(report)}.`;
}

/**
 * The newest main build from before the pull request left the main line, so what others merged since
 * never looks like its work.
 */
async function baselineOf(
  project: Project,
  git: Git,
  sha: string,
): Promise<{ readonly baseline: string; readonly left: string }> {
  const main = await mainRef(project.store);
  if (main === undefined) {
    throw new Failure(
      `There is nothing to compare it with yet. Build ${branchOf(project)} first: goldenflows build`,
    );
  }
  const left = await git.text("merge-base", main.commit, sha).catch(() => "");
  if (left === "") {
    throw new Failure(
      `Git can't find where ${sha.slice(0, 7)} left ${branchOf(project)}. ` +
        "Fetch all of the history: `git fetch --unshallow`, or `fetch-depth: 0` in actions/checkout.",
    );
  }
  if (left === sha) {
    throw new Failure(
      `${sha.slice(0, 7)} is on ${branchOf(project)} already. Build it without --pull, or give the ` +
        "newest commit of the pull request with --commit.",
    );
  }
  const before = new Set(await git.lines("rev-list", left));
  const { line } = await mainBuilds(project.store);
  const baseline = line.findLast(({ build }) => before.has(build.commit.sha));
  if (baseline === undefined) {
    throw new Failure(
      `There is no build of ${branchOf(project)} from before ${left.slice(0, 7)}, where the pull request left it. ` +
        `Record that commit and run: goldenflows build --commit ${left.slice(0, 7)} --complete`,
    );
  }
  return { baseline: baseline.id, left };
}

/**
 * The report of a pull request: as Markdown, as data, or inside the description it belongs to. A description
 * only gets one when there is something to look at.
 */
export async function report(
  project: Project,
  number: number,
  {
    json,
    description,
    failed,
  }: {
    readonly json: boolean;
    readonly description?: string;
    /** Where someone can see why nothing was recorded. */
    readonly failed?: string;
  },
): Promise<string> {
  const into = (text: string): string =>
    description === undefined ? text : intoDescription(description, text);
  if (failed !== undefined) return into(failedText(failed));
  const found = await readDocument(project.store, paths.report(number), readReport);
  if (found === undefined) throw new Failure(`The store has no pull request ${number}.`);
  if (json) return JSON.stringify(found, null, 2);
  if (description !== undefined && !isWorthShowing(found)) return withoutReport(description);
  return into(reportText(found, project.config));
}

/** Marks a pull request that was given up. It can still be looked at. */
export async function closePull(project: Project, number: number): Promise<string> {
  const { store } = project;
  const ref = await readDocument(store, paths.pull(number), readRef);
  if (ref === undefined) throw new Failure(`The store has no pull request ${number}.`);
  if (ref.state === "merged") return `Pull request ${number} is merged, and stays that way.`;
  await putRef(store, paths.pull(number), { ...ref, state: "closed" });
  await writePullList(store);
  return `Closed pull request ${number}. Its flows can still be looked at.`;
}
