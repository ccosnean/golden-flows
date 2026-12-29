import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Config, readConfig } from "@goldenflows/core";
import { listProblems, type Store } from "@goldenflows/store";
import { exit, Failure } from "./failure.ts";
import { openStore, storeAddress } from "./open_store.ts";

export const CONFIG_FILE = "goldenflows.json";
/** What it was called before 0.3. `init` gives it the new name. */
export const OLD_CONFIG_FILE = "golden-flows.json";

/** The settings of the project in `root`, or undefined when it has none. */
export const configFile = (root: string): string | undefined =>
  [CONFIG_FILE, OLD_CONFIG_FILE].map((name) => join(root, name)).find((file) => existsSync(file));

export interface Project {
  readonly root: string;
  readonly config: Config;
  /** The folder the SDK writes to. */
  readonly recording: string;
  readonly store: Store;
}

/** The project in `root`, from its goldenflows.json. `store` goes before the one it names. */
export async function openProject(root: string, store?: string): Promise<Project> {
  const file = configFile(root);
  if (file === undefined) {
    throw new Failure(
      `There is no ${CONFIG_FILE} in ${root}. Run this in a project that has one, or create it:\n` +
        `  { "project": "my-app", "title": "My app" }`,
      exit.usage,
    );
  }
  let document: unknown;
  try {
    document = JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    throw new Failure(`${file} is not JSON: ${(error as Error).message}`, exit.usage);
  }
  const result = readConfig(document);
  if (!result.ok) {
    throw new Failure(`${file} is not right:\n${listProblems(result.problems)}`, exit.usage);
  }
  const config = result.value;
  return {
    root,
    config,
    recording: resolve(root, config.recording ?? ".goldenflows/recording"),
    store: openStore(root, storeAddress(config, store) ?? keptIn(root)),
  };
}

/** The folder of the builds on this computer. One from before 0.3 is used where it is. */
function keptIn(root: string): string {
  const old = ".golden-flows-store";
  return existsSync(join(root, old)) ? old : ".goldenflows/store";
}

/** What messages call the branch that the site shows. */
export const branchOf = ({ config }: Project): string => config.branches?.[0] ?? "the main branch";

/** The project as the viewer names it. */
export function identity({ config }: Project): { id: string; title: string; url?: string } {
  return {
    id: config.project,
    title: config.title,
    ...(config.url !== undefined && { url: config.url }),
  };
}
