import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const flutter = fileURLToPath(new URL("../../../scripts/flutter.ts", import.meta.url));
const cli = fileURLToPath(import.meta.resolve("@goldenflows/cli/bin/goldenflows.js"));

export interface RunOptions {
  readonly cwd: string;
  readonly env?: Record<string, string>;
  /** Shows the output only when it fails. */
  readonly quiet?: boolean;
}

/** Runs a program and returns its answer. When it fails, the error has everything that it wrote. */
export async function run(
  command: string,
  args: readonly string[],
  options: RunOptions,
): Promise<string> {
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    stdio: options.quiet ? "pipe" : "inherit",
  });
  let output = "";
  let answer = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    output += chunk.toString();
    answer += chunk.toString();
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    output += chunk.toString();
  });
  const code = await new Promise<number | null>((done, failed) => {
    child.on("error", failed);
    child.on("close", done);
  });
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} failed (${code}).\n${output}`);
  return answer;
}

/** Records every flow of the app in `cwd` into `out`. */
export const record = (out: string, options: RunOptions): Promise<string> =>
  run(process.execPath, [flutter, "test", "--timeout", "60s", "--tags", "flow"], {
    ...options,
    env: { GOLDENFLOWS_OUT: out },
  });

export const flutterRun = (args: readonly string[], options: RunOptions): Promise<string> =>
  run(process.execPath, [flutter, ...args], options);

export const goldenFlows = (args: readonly string[], options: RunOptions): Promise<string> =>
  run(process.execPath, [cli, ...args], options);
