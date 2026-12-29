import { buildRecording, builtCommits, putBuild } from "@goldenflows/store";
import { checkClosed } from "../closed.ts";
import { Git, pullOf } from "../git.ts";
import { branchOf, type Project } from "../project.ts";
import { count, moveMain, reindex } from "../publish.ts";
import { joinedRecording } from "./validate.ts";

export interface BuildOptions {
  /** Its parts, when it was recorded in several. */
  readonly recordings: readonly string[];
  /** How many parts there should be. A missing one makes the build partial. */
  readonly shards?: number;
  readonly commit: string;
  readonly complete: boolean;
}

/** Stores a recording as the build of a commit on the main line. */
export async function build(project: Project, options: BuildOptions): Promise<string> {
  const git = new Git(project.root);
  const { recording, missing } = await joinedRecording(options.recordings, options.shards);
  const complete = options.complete && missing === 0;
  const sha = await git.commit(options.commit);
  const commit = await git.facts(sha);
  const known = await builtCommits(project.store);
  known.delete(sha);
  const created = new Date().toISOString();
  const made = await buildRecording(project.store, recording, {
    project: project.config.project,
    created,
    commit,
    ancestors: await git.ancestors(sha, known),
    complete,
    ...pullOf(commit.message, project.config.url),
  });
  const { id } = await putBuild(project.store, made);
  await moveMain(project, git, { commit: sha, build: id, updated: created });
  const summary = await reindex(project);
  await checkClosed(project);
  const partial = complete
    ? ""
    : missing > 0
      ? `\n${count(missing, "part")} of the recording ${missing === 1 ? "is" : "are"} missing, so it is stored as a partial build: flows that are not in it are not taken as removed.`
      : "\nStored as a partial build: flows that are missing are not taken as removed. " +
        "Add --complete when every flow was recorded.";
  return `Built ${sha.slice(0, 7)}. ${branchOf(project).replace(/^the/, "The")} has ${summary}${partial}`;
}
