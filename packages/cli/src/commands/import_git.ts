import { type Build, type Flow, fits, formatProblem, paths, readFlow } from "@golden-flows/core";
import { putBuild, putFlow, putPicture, putRef, type StoredPicture } from "@golden-flows/store";
import { exit, Failure } from "../failure.ts";
import { Git, pullOf } from "../git.ts";
import type { Project } from "../project.ts";
import { count, reindex } from "../publish.ts";

/** Pictures read from git at once, to keep memory low. */
const BATCH = 100;

/** What SDKs call the variant of a project that has only one. */
const VARIANT = "default";

interface Files {
  /** `<feature>/<flow>` → file name → git's id of its content. */
  readonly flows: Map<string, Map<string, string>>;
}

export interface ImportOptions {
  /** Only this many of the newest changes. */
  readonly last?: number;
  readonly progress: (message: string) => void;
}

/**
 * Makes builds from pictures that are committed to git, one for each commit of the main line that
 * changed them. Nothing is recorded again, and running it twice gives the same store.
 */
export async function importGit(project: Project, options: ImportOptions): Promise<string> {
  const { committed } = project.config;
  if (committed === undefined) {
    throw new Failure(
      'golden-flows.json needs "committed": where the pictures are and how they were recorded. ' +
        "See spec/schema/config.schema.json.",
      exit.usage,
    );
  }
  const git = new Git(project.root);
  const head = await git.commit("HEAD");
  const commits = await git.lines("rev-list", "--first-parent", head);
  const place = new Map(commits.map((commit, index) => [commit, index]));
  const changed = await git.lines(
    "log",
    "--first-parent",
    "--format=%H",
    head,
    "--",
    committed.folder,
  );
  const wanted = changed.slice(0, options.last).reverse();

  const importer = new Importer(project, git, committed.folder);
  let previous: string | undefined;
  let newest: { commit: string; build: string } | undefined;
  for (const [index, commit] of wanted.entries()) {
    const flows = await importer.flowsAt(commit);
    if (Object.keys(flows).length === 0 && newest === undefined) continue;
    const facts = await git.facts(commit);
    const from = place.get(commit) ?? 0;
    const to = previous === undefined ? from : (place.get(previous) ?? from);
    const { renderer, variant } = committed;
    const build: Build = {
      schema: 2,
      project: project.config.project,
      // Not the time of the import, so importing again gives the same build.
      created: facts.date,
      commit: facts,
      ancestors: commits.slice(from + 1, to + 1),
      ...pullOf(facts.message, project.config.url),
      sdk: { name: "import-git", version: "0" },
      renderer: { family: renderer, versions: { "import-git": "0" } },
      variants: { [VARIANT]: variant },
      defaultVariant: VARIANT,
      coverage: [{ variant: VARIANT, complete: true }],
      flows,
    };
    newest = { commit, build: (await putBuild(project.store, build)).id };
    previous = commit;
    if ((index + 1) % 25 === 0) options.progress(`${index + 1} of ${wanted.length} commits`);
  }
  if (newest === undefined) {
    throw new Failure(`Git has no flows with a flow.json in ${committed.folder}.`);
  }
  const { date } = await git.facts(newest.commit);
  await putRef(project.store, paths.main, {
    schema: 2,
    type: "main",
    name: "main",
    ...newest,
    updated: date,
  });
  const releases = await importReleases(project, git, head);
  const skipped =
    importer.skipped.size > 0
      ? `\n${count(importer.skipped.size, "recording")} from before flow.json existed left out.`
      : "";
  return `Imported ${await reindex(project)} ${count(releases, "release")}.${skipped}`;
}

/** Turns the committed files of a commit into stored flows, each version of a file only once. */
class Importer {
  readonly skipped = new Set<string>();
  readonly #project: Project;
  readonly #git: Git;
  readonly #folder: string;
  readonly #pictures = new Map<string, StoredPicture>();
  readonly #documents = new Map<string, string>();

  constructor(project: Project, git: Git, folder: string) {
    this.#project = project;
    this.#git = git;
    this.#folder = folder.replace(/\/+$/, "");
  }

  async flowsAt(commit: string): Promise<Build["flows"]> {
    const { flows } = await this.#filesAt(commit);
    const unread = new Map<string, Map<string, string>>();
    const result: Build["flows"] = {};
    const keyOf = (id: string, files: Map<string, string>): string =>
      JSON.stringify([id, [...files].sort()]);
    for (const [id, files] of flows) {
      if (!files.has("flow.json")) this.skipped.add(id);
      else if (!this.#documents.has(keyOf(id, files))) unread.set(id, files);
    }

    await this.#readPictures([...unread.values()]);
    const manifests = await this.#git.blobs(
      [...unread.values()].map((files) => files.get("flow.json") ?? ""),
    );
    for (const [id, files] of unread) {
      const flow = parseFlow(id, manifests.get(files.get("flow.json") ?? ""), commit);
      const pictures = new Map<string, StoredPicture>();
      for (const [name, blob] of files) {
        const stored = this.#pictures.get(blob);
        if (stored !== undefined) pictures.set(name, stored);
      }
      this.#documents.set(keyOf(id, files), await putFlow(this.#project.store, flow, pictures));
    }
    for (const [id, files] of flows) {
      const document = this.#documents.get(keyOf(id, files));
      if (document !== undefined) result[id] = { [VARIANT]: document };
    }
    return result;
  }

  async #filesAt(commit: string): Promise<Files> {
    const listing = (
      await this.#git.run(["ls-tree", "-r", "-z", commit, "--", this.#folder])
    ).toString();
    const flows = new Map<string, Map<string, string>>();
    for (const line of listing.split("\0")) {
      const tab = line.indexOf("\t");
      const blob = line.slice(0, tab).split(" ")[2];
      const path = line.slice(tab + 1).slice(this.#folder.length + 1);
      const found = /^([a-z0-9_]+)\/goldens\/([a-z0-9_]+)\/([^/]+\.png|flow\.json)$/.exec(path);
      const [, feature, flow, name] = found ?? [];
      if (blob === undefined || name === undefined) continue;
      const id = `${feature}/${flow}`;
      flows.set(id, (flows.get(id) ?? new Map()).set(name, blob));
    }
    return { flows };
  }

  async #readPictures(flows: readonly Map<string, string>[]): Promise<void> {
    const wanted = new Map<string, string>();
    for (const files of flows) {
      for (const [name, blob] of files) {
        if (name.endsWith(".png") && !this.#pictures.has(blob)) wanted.set(blob, name);
      }
    }
    const ids = [...wanted.keys()];
    for (let at = 0; at < ids.length; at += BATCH) {
      const contents = await this.#git.blobs(ids.slice(at, at + BATCH));
      for (const [blob, content] of contents) {
        const name = wanted.get(blob) ?? "picture.png";
        this.#pictures.set(blob, await putPicture(this.#project.store, name, content));
      }
    }
  }
}

function parseFlow(id: string, content: Buffer | undefined, commit: string): Flow {
  const where = `${id} at ${commit.slice(0, 7)}`;
  let document: unknown;
  try {
    document = JSON.parse(content?.toString() ?? "");
  } catch {
    throw new Failure(`${where}: flow.json is not JSON.`);
  }
  const result = readFlow(document, { feature: id.split("/")[0] ?? "" });
  if (result.ok) return result.value;
  throw new Failure(`${where}:\n${result.problems.map((p) => `  ${formatProblem(p)}`).join("\n")}`);
}

/** Every tag the main line contains, on the commit where it left that line. */
async function importReleases(project: Project, git: Git, head: string): Promise<number> {
  const line = new Set(await git.lines("rev-list", "--first-parent", head));
  const tags = await git.lines(
    "for-each-ref",
    "refs/tags",
    "--format=%(refname:lstrip=2)%09%(creatordate:iso-strict)",
  );
  let imported = 0;
  for (const tag of tags) {
    const [name = "", date = ""] = tag.split("\t");
    const tagged = await git.text("rev-parse", `refs/tags/${name}^{commit}`).catch(() => "");
    if (tagged === "") continue;
    const commit = line.has(tagged)
      ? tagged
      : await git.text("merge-base", head, tagged).catch(() => "");
    if (!line.has(commit) || date === "") continue;
    await putRef(project.store, paths.release(name), {
      schema: 2,
      type: "release",
      name,
      commit,
      live: fits(name, project.config.live ?? []),
      updated: date,
    });
    imported++;
  }
  return imported;
}
