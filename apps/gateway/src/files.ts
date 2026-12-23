import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";

/** The files of a folder that never changes, by their path in it. Nothing outside of it is found. */
export function files(folder: string): (path: string) => Promise<Uint8Array | undefined> {
  const read = new Map<string, Promise<Uint8Array>>();
  const names = readdir(folder, { recursive: true, withFileTypes: true }).then(
    (entries) =>
      new Set(
        entries
          .filter((entry) => entry.isFile())
          .map((entry) =>
            join(entry.parentPath, entry.name)
              .slice(folder.length + 1)
              .replaceAll(sep, "/"),
          ),
      ),
  );
  return async (path) => {
    if (!(await names).has(path)) return undefined;
    const content = read.get(path) ?? readFile(join(folder, path));
    read.set(path, content);
    return content;
  };
}
