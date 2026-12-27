import { execFile } from "node:child_process";
import { promisify } from "node:util";

const homes: Record<string, string> = {
  gcloud: "https://cloud.google.com/sdk/docs/install",
  gh: "https://cli.github.com",
};

/** Runs a program, and says what it said when it fails. */
export async function start(program: string, args: string[], cwd: string): Promise<string> {
  try {
    const options = { cwd, maxBuffer: 64 * 1024 * 1024 };
    return (await promisify(execFile)(program, args, options)).stdout;
  } catch (error) {
    const {
      code,
      stderr = "",
      stdout = "",
    } = error as {
      code?: unknown;
      stderr?: string;
      stdout?: string;
    };
    if (code === "ENOENT") {
      throw new Error(`${program} isn't installed: ${homes[program] ?? "install it first"}`);
    }
    throw new Error((stderr.trim() || stdout.trim() || (error as Error).message).slice(-2000));
  }
}
