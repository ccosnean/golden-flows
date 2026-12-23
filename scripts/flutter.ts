// Runs Flutter at the version in .fvmrc: the one FVM installed, or the `flutter` on the PATH when
// that is the same version (CI). Any other version is refused, because another Flutter draws other
// pictures.
//
// Usage: node scripts/flutter.ts [--dart] <arguments>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const config = fileURLToPath(new URL("../.fvmrc", import.meta.url));
const wanted = (JSON.parse(readFileSync(config, "utf8")) as { flutter: string }).flutter;

const args = process.argv.slice(2);
const tool = args[0] === "--dart" ? "dart" : "flutter";
if (tool === "dart") args.shift();

function works(command: string, commandArgs: string[]): boolean {
  return spawnSync(command, commandArgs, { stdio: "ignore" }).status === 0;
}

function installedVersion(): string | undefined {
  const result = spawnSync("flutter", ["--version", "--machine"], { encoding: "utf8" });
  if (result.status !== 0) return undefined;
  const json = result.stdout.slice(result.stdout.indexOf("{"));
  return (JSON.parse(json) as { frameworkVersion?: string }).frameworkVersion;
}

/** The folder with the programs of the version FVM installed. FVM itself takes seconds to start. */
function installedByFvm(): string | undefined {
  const cache = process.env["FVM_CACHE_PATH"] ?? join(homedir(), "fvm");
  const bin = join(cache, "versions", wanted, "bin");
  try {
    const version = JSON.parse(readFileSync(join(bin, "cache/flutter.version.json"), "utf8")) as {
      frameworkVersion?: string;
    };
    return version.frameworkVersion === wanted ? bin : undefined;
  } catch {
    return undefined;
  }
}

function command(): [string, string[]] {
  const bin = installedByFvm();
  if (bin !== undefined && process.platform !== "win32") return [join(bin, tool), args];
  // FVM finds .fvmrc in the folders above the one it runs in.
  if (works("fvm", ["--version"])) return ["fvm", [tool, ...args]];
  const installed = installedVersion();
  if (installed === wanted) return [tool, args];
  console.error(
    `This repo needs Flutter ${wanted}, found ${installed ?? "none"}.\n` +
      `Install FVM (https://fvm.app) and run: fvm install ${wanted}`,
  );
  process.exit(1);
}

const [executable, commandArgs] = command();
const result = spawnSync(executable, commandArgs, { stdio: "inherit" });
if (result.error) {
  console.error(`${executable} could not start: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
