// Puts together a package for npm: one file with everything inside, next to what it reads.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
  version: string;
};

export interface Package {
  /** The empty folder it is made in. */
  readonly out: string;
  readonly name: string;
  readonly description: string;
  readonly keywords: readonly string[];
  /** Where its README is, from the top of the repo. */
  readonly readme: string;
  readonly dependencies?: Record<string, string>;
}

export function emptied(folder: string): string {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder);
  return folder;
}

/** Writes what npm wants to know. The command is the file with the name of the package. */
export function writeAbout({ out, name, description, keywords, readme, dependencies }: Package) {
  const manifest = {
    name,
    version,
    description,
    keywords,
    license: "MIT",
    homepage: "https://goldenflows.web.app",
    repository: { type: "git", url: "git+https://github.com/ccosnean/golden-flows.git" },
    bugs: "https://github.com/ccosnean/golden-flows/issues",
    type: "module",
    bin: { [name]: `${name}.js` },
    engines: { node: ">=22.18.0" },
    ...(dependencies && { dependencies }),
  };
  writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  cpSync(join(repo, readme), join(out, "README.md"));
  cpSync(join(repo, "LICENSE"), join(out, "LICENSE"));
}

/** What people get: packs it, and unpacks it far from this repo. Take the folder away afterwards. */
export function unpacked(out: string): { readonly trial: string; readonly folder: string } {
  const trial = mkdtempSync(join(tmpdir(), "golden-flows-npm-"));
  const args = ["pack", "--json", "--pack-destination", trial];
  const said = execFileSync("npm", args, { cwd: out, encoding: "utf8", stdio: "pipe" });
  const file = /"filename": "([^"]+)"/.exec(said)?.[1];
  if (file === undefined) throw new Error(`npm pack named no file: ${said}`);
  execFileSync("tar", ["-xzf", join(trial, file), "-C", trial]);
  return { trial, folder: join(trial, "package") };
}

export { version };
