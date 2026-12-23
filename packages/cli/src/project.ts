import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Config, readConfig } from "@golden-flows/core";
import { listProblems, type Store } from "@golden-flows/store";
import { exit, Failure } from "./failure.ts";
import { openStore } from "./open_store.ts";

export const CONFIG_FILE = "golden-flows.json";

export interface Project {
  readonly root: string;
  readonly config: Config;
  /** The folder the SDK writes to. */
  readonly recording: string;
  readonly store: Store;
}

/** The project in `root`, from its golden-flows.json. `store` goes before the one it names. */
export async function openProject(root: string, store?: string): Promise<Project> {
  const file = join(root, CONFIG_FILE);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    throw new Failure(
      `There is no ${CONFIG_FILE} in ${root}. Run this in a project that has one, or create it:\n` +
        `  { "project": "my-app", "title": "My app" }`,
      exit.usage,
    );
  }
  let document: unknown;
  try {
    document = JSON.parse(text);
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
    recording: resolve(root, config.recording ?? ".golden-flows"),
    store: openStore(root, store ?? config.store ?? ".golden-flows-store"),
  };
}

/** The project as the viewer names it. */
export function identity({ config }: Project): { id: string; title: string; url?: string } {
  return {
    id: config.project,
    title: config.title,
    ...(config.url !== undefined && { url: config.url }),
  };
}
