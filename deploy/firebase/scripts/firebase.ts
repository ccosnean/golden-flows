import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import manifest from "../package.json" with { type: "json" };

/** How `firebase` is started, at the version this was tested with: the one that is installed, or else npx gets it. */
export function firebase(...args: string[]): [program: string, args: string[]] {
  try {
    const file = createRequire(import.meta.url).resolve("firebase-tools/package.json");
    const { bin } = JSON.parse(readFileSync(file, "utf8")) as { bin: { firebase: string } };
    return [process.execPath, [join(dirname(file), bin.firebase), ...args]];
  } catch {
    const version = manifest.devDependencies["firebase-tools"];
    return ["npx", ["--yes", `firebase-tools@${version}`, ...args]];
  }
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
