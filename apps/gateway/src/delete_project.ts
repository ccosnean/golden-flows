// Deletes a project for good: its keys, who may see it, its name, and every file.
import { mapInTurns } from "@golden-flows/store";
import type { Files } from "./api.ts";
import type { Documents } from "./documents.ts";
import { KEYS } from "./keys.ts";
import type { Deleted, ProjectContents } from "./wire.ts";

/** Files between two looks at the clock. */
const AT_ONCE = 500;

export async function contentsOf(files: Files, project: string): Promise<ProjectContents> {
  const all = await files.list(`${project}/`);
  const count = (folder: string): number =>
    all.filter((file) => file.startsWith(`${project}/${folder}/`)).length;
  return { files: all.length, versions: count("builds"), pulls: count("refs/pulls") };
}

/**
 * Does as much as fits in `ms`, and says how many files are left. The files go last: while there are
 * some, the project is still in the list, so someone can go on with it.
 */
export async function deleteProject(
  { documents, files }: { readonly documents: Documents; readonly files: Files },
  project: string,
  forgetPeople: () => Promise<void>,
  ms: number,
): Promise<Deleted> {
  const ends = Date.now() + ms;
  // First, so nothing new comes in meanwhile.
  const keys = (await documents.list(KEYS)).filter(({ fields }) => fields["project"] === project);
  await mapInTurns(keys, ({ id }) => documents.remove(KEYS, id));
  await forgetPeople();
  await documents.remove("projects", project);
  // Until a look finds nothing: something could still have been on its way.
  for (;;) {
    const all = await files.list(`${project}/`);
    if (all.length === 0) return { left: 0 };
    for (let at = 0; at < all.length; at += AT_ONCE) {
      if (Date.now() >= ends) return { left: all.length - at };
      await mapInTurns(all.slice(at, at + AT_ONCE), (file) => files.remove(file));
    }
  }
}
