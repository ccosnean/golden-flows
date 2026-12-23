import { fits, paths } from "@golden-flows/core";
import { mainBuilds, putRef } from "@golden-flows/store";
import { Failure } from "../failure.ts";
import { Git } from "../git.ts";
import type { Project } from "../project.ts";
import { reindex } from "../publish.ts";

/** Marks what a tag shipped: the newest build its commit contains. */
export async function release(
  project: Project,
  options: { readonly tag: string; readonly live: boolean },
): Promise<string> {
  const git = new Git(project.root);
  const commit = await git.commit(options.tag);
  const { line } = await mainBuilds(project.store);
  const history = new Set(await git.lines("rev-list", commit));
  const shipped = line.findLast(({ build }) => history.has(build.commit.sha));
  if (shipped === undefined) {
    throw new Failure(`No build was made of ${options.tag} or anything before it.`);
  }
  await putRef(project.store, paths.release(options.tag), {
    schema: 2,
    type: "release",
    name: options.tag,
    commit,
    build: shipped.id,
    live: options.live || fits(options.tag, project.config.live ?? []),
    updated: new Date().toISOString(),
  });
  await reindex(project);
  return `${options.tag} shipped the build of ${shipped.build.commit.sha.slice(0, 7)}.`;
}
