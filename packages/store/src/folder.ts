import { randomUUID } from "node:crypto";
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkPath, type Store } from "./store.ts";

/** A store in a folder on this computer. */
export class FolderStore implements Store {
  readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  async read(path: string): Promise<Uint8Array | undefined> {
    checkPath(path);
    return orMissing(readFile(join(this.root, path)));
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    checkPath(path);
    const file = join(this.root, path);
    await mkdir(dirname(file), { recursive: true });
    // Under another name first: a rename replaces a file in one step.
    const draft = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(draft, content);
      await rename(draft, file);
    } catch (error) {
      await rm(draft, { force: true });
      throw error;
    }
  }

  async has(path: string): Promise<boolean> {
    checkPath(path);
    return (await orMissing(access(join(this.root, path)).then(() => true))) ?? false;
  }

  /** One computer, one person: nobody else writes. */
  async update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    const content = await make();
    if (content !== undefined) await this.write(path, content);
  }

  async list(prefix: string): Promise<string[]> {
    const folder = prefix.slice(0, prefix.lastIndexOf("/") + 1);
    if (folder !== "") checkPath(folder.slice(0, -1));
    const entries = await orMissing(
      readdir(join(this.root, folder), { recursive: true, withFileTypes: true }),
    );
    return (entries ?? [])
      .filter((entry) => entry.isFile() && !entry.name.endsWith(".tmp"))
      .map((entry) =>
        join(entry.parentPath, entry.name).slice(join(this.root, "/").length).replaceAll("\\", "/"),
      )
      .filter((path) => path.startsWith(prefix))
      .sort();
  }
}

async function orMissing<T>(work: Promise<T>): Promise<T | undefined> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}
