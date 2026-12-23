import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { Failure } from "./failure.ts";

/** The built viewer: reads one of its files, or gives undefined when it has no such file. */
export type Viewer = (path: string) => Promise<Uint8Array | undefined>;

export async function folderViewer(folder: string): Promise<Viewer> {
  await stat(join(folder, "index.html")).catch(() => {
    throw new Failure("The viewer is not built. Run: pnpm build");
  });
  return (path) => readFile(join(folder, path)).catch(() => undefined);
}
