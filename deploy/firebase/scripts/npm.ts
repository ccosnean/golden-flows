// Makes the package `golden-flows-host` for npm in npm/, and tries it the way it is installed.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { emptied, unpacked, version, writeAbout } from "../../../scripts/npm_package.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = emptied(join(root, "npm"));
await build({
  input: join(root, "scripts/host.ts"),
  platform: "node",
  output: { file: join(out, "golden-flows-host.js"), format: "esm", codeSplitting: false },
  logLevel: "warn",
});
const gateway = dirname(fileURLToPath(import.meta.resolve("@golden-flows/gateway/package.json")));
cpSync(join(gateway, "dist"), join(out, "gateway"), { recursive: true });
const { devDependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  devDependencies: { "firebase-tools": string };
};
writeAbout({
  out,
  name: "golden-flows-host",
  description: "Hosts Golden Flows on your own Firebase project, for the people you let in.",
  keywords: ["golden-flows", "firebase", "self-hosted"],
  readme: "deploy/firebase/package.README.md",
  dependencies: { "firebase-tools": devDependencies["firebase-tools"] },
});

const { trial, folder } = unpacked(out);
try {
  symlinkSync(join(root, "node_modules"), join(folder, "node_modules"));
  const command = join(folder, "golden-flows-host.js");
  const said = execFileSync(process.execPath, [command, "--version"], { encoding: "utf8" }).trim();
  if (said !== version) throw new Error(`It says it is version "${said}", not ${version}.`);
  // Nothing is set up here, so it has to say so before it sends anything anywhere.
  const { status, stderr } = spawnSync(process.execPath, [command, "deploy"], {
    cwd: trial,
    encoding: "utf8",
  });
  if (status !== 1 || !stderr.includes("run set-up again")) {
    throw new Error(`deploy without site.json ended with ${status}: ${stderr}`);
  }
} finally {
  rmSync(trial, { recursive: true, force: true });
}
console.log(`${out} is ready for npm, version ${version}.`);
