import { paths, type Ref, type Report } from "@goldenflows/core";
import {
  computePull,
  mainRef,
  mapInTurns,
  pullRefs,
  putRef,
  putReport,
  refBytes,
  updateMain,
  writeLine,
  writePullList,
} from "@goldenflows/store";
import { Failure } from "./failure.ts";
import type { Git } from "./git.ts";
import { branchOf, identity, type Project } from "./project.ts";

/** Moves the main line to a commit, never back: a build of an older commit only fills its place. */
export async function moveMain(
  project: Project,
  git: Git,
  to: { commit: string; build: string; updated: string },
): Promise<void> {
  const moved = refBytes({ schema: 2, type: "main", name: "main", ...to });
  await project.store.update(paths.main, async () => {
    const now = await mainRef(project.store);
    if (now === undefined || now.commit === to.commit) return moved;
    if (await git.contains(now.commit, to.commit)) return undefined;
    if (!(await git.contains(to.commit, now.commit))) {
      throw new Failure(
        `${to.commit.slice(0, 7)} doesn't follow ${now.commit.slice(0, 7)}, where ${branchOf(project)} is. ` +
          `Build from there. If its history was rewritten, delete refs/main.json in the store.`,
      );
    }
    return moved;
  });
}

/** Computes the index of the main line again and says what is in it. */
export async function reindex(project: Project): Promise<string> {
  const made = await updateMain(project.store, identity(project));
  if (made === undefined) throw new Failure("The store has no builds yet. Run: goldenflows build");
  for (const ref of await pullRefs(project.store)) {
    if (ref.state !== "open" || !made.merged.has(Number(ref.name))) continue;
    await putRef(project.store, paths.pull(Number(ref.name)), { ...ref, state: "merged" });
  }
  await writePullList(project.store);
  const { flows, versions } = made.index;
  const left =
    made.outside > 0
      ? ` ${made.outside} builds are not on ${branchOf(project)} and are left out.`
      : "";
  const present = flows.filter((flow) => !flow.removed).length;
  return `${count(present, "flow")} in ${count(versions.length, "version")}.${left}`;
}

/** Pull requests worked on at the same time. Each asks for many files at once itself. */
const PULLS_AT_ONCE = 4;

/** Shows a pull request where it is now. Its place in the list comes last. */
export async function publishPull(project: Project, ref: Ref): Promise<Report> {
  const report = await writePull(project, ref);
  await writePullList(project.store);
  return report;
}

async function writePull(project: Project, ref: Ref): Promise<Report> {
  const { line, changes, report } = await computePull(project.store, {
    project: identity(project),
    ref,
    settings: project.config,
  });
  await putReport(project.store, Number(ref.name), report);
  await writeLine(project.store, line);
  await putRef(project.store, paths.pull(Number(ref.name)), { ...ref, changes });
  return report;
}

/** Computes everything the viewer reads again, from builds and refs. */
export async function reindexAll(project: Project): Promise<string> {
  const summary = await reindex(project);
  const refs = await pullRefs(project.store);
  if (refs.length === 0) return summary;
  await mapInTurns(refs, (ref) => writePull(project, ref), PULLS_AT_ONCE);
  await writePullList(project.store);
  return `${summary} ${count(refs.length, "pull request")}.`;
}

export const count = (number: number, word: string): string =>
  `${number} ${word}${number === 1 ? "" : "s"}`;
