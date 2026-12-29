import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/** The `firebase` command that belongs to this version. */
export function firebase(): string {
  const manifest = createRequire(import.meta.url).resolve("firebase-tools/package.json");
  const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin: { firebase: string } };
  return join(dirname(manifest), bin.firebase);
}

/** Runs a program in this terminal, where it may ask things, and says how it ended and what it said. */
export type Show = (
  program: string,
  args: readonly string[],
  cwd: string,
) => Promise<{ code: number; said: string }>;

export const show: Show = (program, args, cwd) =>
  new Promise((done, failed) => {
    const child = spawn(program, args, { cwd, stdio: ["inherit", "pipe", "pipe"] });
    let said = "";
    child.stdout.on("data", (text: Buffer) => {
      said += text;
      process.stdout.write(text);
    });
    child.stderr.on("data", (text: Buffer) => {
      said += text;
      process.stderr.write(text);
    });
    child.on("error", failed);
    child.on("close", (code) => done({ code: code ?? 1, said }));
  });
