import { paths, type Report, readBuild, readRef, readReport } from "@goldenflows/core";
import { judgeBuilds, mainBuilds, readDocument } from "@goldenflows/store";
import { exit, Failure } from "../failure.ts";
import { Git, pullOf } from "../git.ts";
import { branchOf, identity, type Project } from "../project.ts";
import { count } from "../publish.ts";
import type { Outcome } from "./check.ts";

/** A pull request between two builds of the main line, and what it showed before it was merged. */
interface Merged {
  readonly number: number;
  readonly report: Report | undefined;
  /** What it was compared with, and what it was then. */
  readonly baseline: string | undefined;
  readonly flows: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/**
 * What the newest version of the main line changed that no pull request had shown. Two changes that
 * are fine apart can do that together, and so can a commit that came without a pull request.
 */
export async function merged(project: Project, name: string): Promise<Outcome> {
  const { store } = project;
  const git = new Git(project.root);
  const commit = await git.commit(name);
  const { line } = await mainBuilds(store);
  const at = line.findIndex(({ build }) => build.commit.sha === commit);
  const after = line[at];
  if (after === undefined) {
    throw new Failure(
      `${commit.slice(0, 7)} has no build on ${branchOf(project)}. Run: goldenflows build`,
    );
  }
  const before = line[at - 1];
  if (before === undefined) return { code: exit.ok, text: "This is the first version." };

  const { report } = await judgeBuilds(store, {
    project: identity(project),
    before,
    after,
    files: [],
    settings: {},
    unstable: [],
  });
  const range = `${before.build.commit.sha}..${commit}`;
  const subjects = await git.lines("log", "--first-parent", "--format=%s", range);
  const numbers = subjects.flatMap((subject) => pullOf(subject, undefined).pull?.number ?? []);
  const pulls = await Promise.all(numbers.map((number) => readMerged(project, number)));
  // Only then the pull request has seen exactly this.
  const alone = pulls.length === 1 && subjects.length === 1 && pulls[0]?.baseline === before.id;

  const surprises = report.flows.filter(({ id, variants }) => {
    const shown = pulls.filter((pull) => pull.report?.flows.some((flow) => flow.id === id));
    if (!alone) return shown.length === 0;
    return !variants.every(
      (variant) => pulls[0]?.flows[id]?.[variant] === after.build.flows[id]?.[variant],
    );
  });
  const names = pulls.map(({ number }) => `#${number}`).join(", ");
  const since = before.build.commit.sha.slice(0, 7);
  if (surprises.length === 0) {
    const changed = report.flows.length;
    return {
      code: exit.ok,
      text:
        changed === 0
          ? `No flow changed since ${since}.`
          : `${count(changed, "flow")} changed since ${since}, as ${names} showed.`,
    };
  }
  const unseen = pulls.filter((pull) => pull.report === undefined).map(({ number }) => number);
  return {
    code: exit.failed,
    text: [
      `${count(surprises.length, "flow")} changed on ${branchOf(project)} in a way that no pull request showed:`,
      ...surprises.map(({ id, title, status }) => `  - ${title}, ${id}: ${status}`),
      names === "" ? "No pull request was merged." : `Merged since ${since}: ${names}.`,
      ...(unseen.length > 0
        ? [`Never recorded: ${unseen.map((one) => `#${one}`).join(", ")}.`]
        : []),
    ].join("\n"),
  };
}

async function readMerged({ store }: Project, number: number): Promise<Merged> {
  const [report, ref] = await Promise.all([
    readDocument(store, paths.report(number), readReport),
    readDocument(store, paths.pull(number), readRef),
  ]);
  const build =
    ref?.build === undefined
      ? undefined
      : await readDocument(store, paths.preview(ref.commit, ref.build), readBuild);
  return { number, report, baseline: ref?.baseline, flows: build?.flows ?? {} };
}
