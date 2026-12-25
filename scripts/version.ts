// One version covers the whole repo. `node scripts/version.ts 0.2.0` writes it everywhere it is said;
// without a version it checks that all of them agree.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const VERSION = "\\d+\\.\\d+\\.\\d+";
/** How each kind of file says it. The first group is what comes before the version. */
const patterns: Record<string, RegExp> = {
  "package.json": new RegExp(`^(  "version": ")(${VERSION})`, "m"),
  "pubspec.yaml": new RegExp(`^(version: )(${VERSION})`, "m"),
  // The SDK that the demo uses from this repo.
  "pubspec.lock": new RegExp(`^(  golden_flows:\\n(?: {4}.*\\n)*?    version: ")(${VERSION})`, "m"),
  "version.dart": new RegExp(`^(const String goldenFlowsVersion = ')(${VERSION})`, "m"),
  // The version that the instructions install.
  "README.md": new RegExp(`(golden-flows\\.git(?:"[^}]*?"ref":"|\\n.*\\n +ref: )v)(${VERSION})`),
  "quick-start.md": new RegExp(`(golden-flows\\.git"[^}]*?"ref":"v|--branch v)(${VERSION})`),
  "version.ts": new RegExp(`^(export const version = ")(${VERSION})`, "m"),
};

const wanted = process.argv[2];
if (wanted !== undefined && !new RegExp(`^${VERSION}$`).test(wanted)) {
  console.error(`"${wanted}" is not a version such as 1.2.0.`);
  process.exit(1);
}

const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
});
const files = listed
  .split("\n")
  .filter((path) => Object.hasOwn(patterns, basename(path)) && path !== "scripts/version.ts");

const said = new Map<string, string[]>();
for (const path of files) {
  const text = readFileSync(root + path, "utf8");
  // Every place: a guide can say it more than once.
  const { source, flags } = patterns[basename(path)] as RegExp;
  const pattern = new RegExp(source, `${flags}g`);
  const found = new Set([...text.matchAll(pattern)].map((match) => match[2] as string));
  if (found.size === 0) {
    // Other lock files and guides don't name it.
    if (path.endsWith(".lock") || path.endsWith("README.md")) continue;
    console.error(`${path} says no version.`);
    process.exit(1);
  }
  if (wanted !== undefined) {
    const changed = text.replace(pattern, `$1${wanted}`);
    if (changed !== text) writeFileSync(root + path, changed);
  }
  for (const now of wanted === undefined ? found : [wanted]) {
    said.set(now, [...(said.get(now) ?? []), path]);
  }
}
if (said.size !== 1) {
  console.error("The versions differ. Set one with: node scripts/version.ts <version>");
  for (const [version, paths] of said) console.error(`  ${version}: ${paths.join(", ")}`);
  process.exit(1);
}
console.log(`Version ${[...said.keys()][0]} in ${[...said.values()].flat().length} files.`);
