import {
  type Listed,
  type Projects,
  paths,
  type Read,
  readIndex,
  readPulls,
} from "@golden-flows/core";

/** A name the address of a project can have. */
export const isProject = (folder: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(folder);

/** How many flows a project shows a screen of. */
const COVER = 4;

/** What is in the bucket, for people to choose from. */
export async function listProjects(
  folders: readonly string[],
  read: (path: string) => Promise<Uint8Array | undefined>,
): Promise<Projects> {
  const found = await Promise.all(folders.filter(isProject).map((id) => describe(id, read)));
  const taken = (title: string): boolean => found.filter((one) => one.title === title).length > 1;
  const projects = found.map((one) =>
    taken(one.title) ? { ...one, title: `${one.title} (${one.id})` } : one,
  );
  projects.sort((a, b) => a.title.localeCompare(b.title, "en") || a.id.localeCompare(b.id, "en"));
  return { schema: 2, projects };
}

/** One that can't be read is there too: opening it says what is wrong with it. */
async function describe(
  id: string,
  read: (path: string) => Promise<Uint8Array | undefined>,
): Promise<Listed> {
  async function load<T>(path: string, reader: (document: unknown) => Read<T>) {
    const content = await read(`${id}/${path}`);
    if (content === undefined) return undefined;
    try {
      const document = reader(JSON.parse(new TextDecoder().decode(content)));
      return document.ok ? document.value : undefined;
    } catch {
      return undefined;
    }
  }
  const [index, list] = await Promise.all([
    load(paths.index("main"), readIndex),
    load(paths.pullList, readPulls),
  ]);
  const flows = (index?.flows ?? []).filter((flow) => !flow.removed);
  const cover = flows.flatMap(({ variants }) => {
    const shown = variants[index?.defaultVariant ?? ""] ?? Object.values(variants)[0];
    // The first screens of most flows are the same one.
    return shown?.cover.at(-1) ?? [];
  });
  return {
    id,
    title: index?.project.title ?? id,
    flows: flows.length,
    pulls: (list?.pulls ?? []).filter(({ state }) => state === "open").length,
    ...(index !== undefined && { updated: index.updated }),
    cover: [...new Set(cover)].slice(0, COVER),
  };
}
