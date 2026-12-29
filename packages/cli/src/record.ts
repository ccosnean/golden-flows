import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { fits, flowId } from "@goldenflows/core";
import type { Recording } from "@goldenflows/store";
import { validRecording } from "./commands/validate.ts";
import { exit, Failure } from "./failure.ts";
import type { Project } from "./project.ts";

/** How much of what a command wrote is worth showing. */
const TAIL = 80;

/**
 * Where a test runner is, and the calls that led to an error. There are so many of them that the error
 * itself would be cut off.
 */
const NOISE = [
  /^\d\d:\d\d \+\d+/,
  /^#\d+ +\S/,
  /^<asynchronous suspension>$/,
  /^\(elided .+ frames? from /,
  /^ +at .+:\d+:\d+\)?$/,
];

/** The end of what a command wrote, with what helps to understand it. */
export function telling(output: string): string {
  const lines = output.split("\n").map((line) => line.slice(line.lastIndexOf("\r") + 1).trimEnd());
  const kept = lines.filter((line) => !NOISE.some((noise) => noise.test(line)));
  // Nothing but noise is still better than nothing.
  const said = kept.some((line) => line !== "") ? kept : lines;
  return said.slice(-TAIL).join("\n").trim();
}

export interface Recorded {
  /** Undefined when no flow ran to its end. */
  readonly recording: Recording | undefined;
  /** Whether every flow ran to its end. */
  readonly complete: boolean;
  /** The end of what the command wrote. */
  readonly output: string;
}

/** The command that records the flows of a project. */
export function recordCommand({ config }: Project): string {
  if (config.record !== undefined) return config.record;
  throw new Failure(
    'goldenflows.json doesn\'t say how to record. Add the command: "record": "flutter test --tags flow"',
    exit.usage,
  );
}

/** Runs the project's own command in `cwd`, and reads what it recorded into `out`. */
export async function recordFlows(
  command: string,
  { cwd, out, only }: { cwd: string; out: string; only: readonly string[] },
): Promise<Recorded> {
  const { code, output } = await runInShell(command, cwd, {
    GOLDENFLOWS_OUT: out,
    GOLDENFLOWS_ONLY: only.join(","),
    // For an SDK from before 0.3.
    GOLDEN_FLOWS_OUT: out,
    GOLDEN_FLOWS_ONLY: only.join(","),
  });
  const wrote = await access(join(out, "bundle.json")).then(
    () => true,
    () => false,
  );
  if (!wrote) return { recording: undefined, complete: false, output };
  const recording = await validRecording(out);
  // An older SDK records all of them, whatever it is asked.
  const flows =
    only.length === 0
      ? recording.flows
      : recording.flows.filter(({ flow }) => fits(flowId(flow), only));
  return { recording: { ...recording, flows }, complete: code === 0, output };
}

export async function runInShell(
  command: string,
  cwd: string,
  env: Record<string, string> = {},
): Promise<{ readonly code: number | null; readonly output: string }> {
  const child = spawn(command, {
    cwd,
    shell: true,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text: string) => {
      output = (output + text).slice(-100_000);
    });
  }
  const code = await new Promise<number | null>((done, failed) => {
    child.on("error", (error) => failed(new Failure(`${command} can't start: ${error.message}`)));
    child.on("close", done);
  });
  return { code, output: telling(output.trim()) };
}
