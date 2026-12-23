import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareFlows, type Flow } from "@golden-flows/core";
import {
  buildRecording,
  MemoryStore,
  putUnstable,
  type Recording,
  readStoredFlow,
  type Store,
} from "@golden-flows/store";
import { exit, Failure } from "../failure.ts";
import { Git } from "../git.ts";
import type { Project } from "../project.ts";
import { count } from "../publish.ts";
import { recordCommand, recordFlows } from "../record.ts";
import type { Outcome } from "./check.ts";
import { validRecording } from "./validate.ts";

/**
 * Names the flows that don't come out the same every time: records the code again and again, or reads
 * recordings that were made of it elsewhere.
 */
export async function stable(
  project: Project,
  options: {
    /** Recordings of the same code. Without any it makes them itself. */
    readonly recordings: readonly string[];
    readonly times: number;
    readonly only: readonly string[];
    /** Remember them in the store, so reports set them apart. */
    readonly remember: boolean;
    readonly progress: (message: string) => void;
  },
): Promise<Outcome> {
  const { recordings, only, remember, progress } = options;
  const times = recordings.length || options.times;
  if (times < 2)
    throw new Failure("One recording can't differ from itself. Two are the least.", exit.usage);
  if (remember && only.length > 0) {
    throw new Failure("--remember needs every flow, so leave --only out.", exit.usage);
  }
  const git = new Git(project.root);
  const commit = await git.facts(await git.commit("HEAD"));
  const store: Store = new MemoryStore();
  let first: Map<string, Flow> | undefined;
  /** What differs, and in how many recordings. */
  const found = new Map<string, Map<string, number>>();
  for (let time = 1; time <= times; time++) {
    const work = await mkdtemp(join(tmpdir(), "golden-flows-stable-"));
    try {
      const folder = recordings[time - 1];
      const recording =
        folder === undefined
          ? await record(project, join(work, "recording"), { only, name: `${time} of ${times}` })
          : await validRecording(folder);
      const { flows } = await buildRecording(store, recording, {
        project: project.config.project,
        created: new Date().toISOString(),
        commit,
        ancestors: [],
        complete: true,
      });
      const documents = new Map<string, Flow>();
      for (const [id, variants] of Object.entries(flows)) {
        for (const [variant, document] of Object.entries(variants)) {
          documents.set(`${id} ${variant}`, await readStoredFlow(store, document));
        }
      }
      first ??= documents;
      for (const [name, step] of differences(first, documents)) {
        const steps = found.get(name) ?? new Map<string, number>();
        found.set(name, steps.set(step, (steps.get(step) ?? 0) + 1));
      }
      progress(`${time} of ${times}: ${count(found.size, "unstable flow")} so far`);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }
  const flows = [...new Set([...found.keys()].map((name) => name.split(" ")[0] ?? ""))].sort();
  if (remember) {
    const updated = new Date().toISOString();
    await putUnstable(project.store, { schema: 2, commit: commit.sha, updated, times, flows });
  }
  if (flows.length === 0) {
    return {
      code: exit.ok,
      text: `${count(first?.size ?? 0, "recorded flow")}, ${times} times: all the same.`,
    };
  }
  const lines = [...found].flatMap(([name, steps]) =>
    [...steps].map(([step, often]) => `  - ${name}, ${step}: in ${often} of ${times - 1}`),
  );
  return {
    code: exit.failed,
    text: `${count(flows.length, "flow")} came out differently with the same code:\n${lines.join("\n")}`,
  };
}

async function record(
  project: Project,
  out: string,
  { only, name }: { readonly only: readonly string[]; readonly name: string },
): Promise<Recording> {
  const command = recordCommand(project);
  const { recording, complete, output } = await recordFlows(command, {
    cwd: project.root,
    out,
    only,
  });
  if (recording !== undefined && complete) return recording;
  throw new Failure(`Recording ${name} failed:\n${output}`);
}

function* differences(
  first: ReadonlyMap<string, Flow>,
  now: ReadonlyMap<string, Flow>,
): Generator<[name: string, step: string]> {
  for (const name of new Set([...first.keys(), ...now.keys()])) {
    const { status, steps } = compareFlows(first.get(name), now.get(name));
    if (status === "same") continue;
    const changed = steps.filter((step) => step.status !== "same");
    if (changed.length === 0) yield [name, "its title or start"];
    for (const { before, after } of changed) yield [name, (after ?? before)?.name ?? ""];
  }
}
