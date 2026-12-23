import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { paths } from "@golden-flows/core";
import {
  buildRecording,
  computeMain,
  MemoryStore,
  mainBuilds,
  putBuild,
  readRecording,
  type Store,
  sha256,
  writeLine,
} from "@golden-flows/store";
import { Git } from "./git.ts";
import { identity, type Project } from "./project.ts";

/**
 * The project's store with the latest recording on top as a draft. The draft lives in memory: looking
 * at work never stores it.
 */
export class DraftView {
  readonly #project: Project;
  #signature: string | undefined;
  #current: Promise<Store> | undefined;

  constructor(project: Project) {
    this.#project = project;
  }

  /** `fresh` looks whether something was recorded or built since the last time. */
  async store(fresh: boolean): Promise<Store> {
    if (this.#current !== undefined && !fresh) return this.#current;
    const signature = await this.#signatureNow();
    if (this.#current === undefined || signature !== this.#signature) {
      this.#signature = signature;
      this.#current = this.#make();
      // A failure is reported to whoever asked, and tried again next time.
      this.#current.catch(() => {
        this.#signature = undefined;
        this.#current = undefined;
      });
    }
    return this.#current;
  }

  async #make(): Promise<Store> {
    const { store, recording: folder, config } = this.#project;
    const result = await readRecording(folder).catch(() => undefined);
    if (result === undefined) return store;
    if (!result.ok) {
      console.error(`The recording in ${folder} is left out:\n  ${result.problems.join("\n  ")}`);
      return store;
    }
    const memory = new MemoryStore(store);
    const git = new Git(this.#project.root);
    const now = new Date().toISOString();
    const commit = await git
      .commit("HEAD")
      .then((sha) => git.facts(sha))
      .catch(() => ({ sha: "0".repeat(40), date: now }));
    const build = await buildRecording(memory, result.recording, {
      project: config.project,
      created: now,
      commit,
      ancestors: [],
      draft: true,
      // Often only some flows are recorded while working, so a missing one says nothing.
      complete: false,
    });
    const newest = (await mainBuilds(store)).line.at(-1)?.build;
    const isNew = Object.entries(build.flows).some(([id, variants]) =>
      Object.entries(variants).some(
        ([variant, document]) => newest?.flows[id]?.[variant] !== document,
      ),
    );
    if (!isNew) return store;
    const draft = await putBuild(memory, build);
    const line = await computeMain(memory, { project: identity(this.#project), draft });
    if (line !== undefined) await writeLine(memory, line);
    return memory;
  }

  /** Changes when a flow is recorded or a build is published. */
  async #signatureNow(): Promise<string> {
    const { recording, store } = this.#project;
    const entries = await readdir(recording, { recursive: true }).catch(() => []);
    const files = entries
      .filter((file) => file.endsWith("flow.json"))
      .map((file) => join(recording, file))
      .sort();
    const times = await Promise.all(
      files.map((file) =>
        stat(file).then(
          (found) => found.mtimeMs,
          () => 0,
        ),
      ),
    );
    const index = await store.read(paths.index("main"));
    return JSON.stringify([files, times, index && sha256(index)]);
  }
}
