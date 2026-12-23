// Runs commands on a sample project of their own, the way a terminal would.
import { join } from "node:path";
import { type Index, readIndex } from "@golden-flows/core";
import { FolderStore, readDocument } from "@golden-flows/store";
import { afterEach, beforeEach, vi } from "vitest";
import { main } from "../src/main.ts";
import { SampleProject } from "./sample.ts";

// e2e opens the real one.
export const noViewer = () => Promise.reject(new Error("No viewer here."));

/** Each test gets a new project. Importing this is what makes one. */
export const here: { project: SampleProject } = {
  get project(): SampleProject {
    if (current === undefined) throw new Error("Only a test has a project.");
    return current;
  },
  set project(project) {
    current = project;
  },
};
let current: SampleProject | undefined;

beforeEach(() => {
  current = new SampleProject();
});
afterEach(() => {
  current?.remove();
  vi.restoreAllMocks();
});

export async function run(
  ...args: string[]
): Promise<{ code: number; out: string; error: string }> {
  const out: string[] = [];
  const error: string[] = [];
  vi.spyOn(console, "log").mockImplementation((text: string) => void out.push(text));
  vi.spyOn(console, "error").mockImplementation((text: string) => void error.push(text));
  const place = args.includes("--project") ? [] : ["--project", here.project.root];
  const code = await main([...args, ...place], noViewer);
  return { code, out: out.join("\n"), error: error.join("\n") };
}

export async function index(): Promise<Index> {
  const store = new FolderStore(join(here.project.root, ".golden-flows-store"));
  const found = await readDocument(store, "index/main.json", readIndex);
  if (found === undefined) throw new Error("no index");
  return found;
}

export const labels = async (): Promise<string[]> =>
  (await index()).versions.map(({ label }) => label);
