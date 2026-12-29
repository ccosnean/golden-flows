// Makes the package `golden-flows` for npm in npm/, and tries it the way it is installed.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { emptied, unpacked, version, writeAbout } from "../../../scripts/npm_package.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = emptied(join(root, "npm"));
await build({
  input: join(root, "src/npm.ts"),
  platform: "node",
  output: { file: join(out, "golden-flows.js"), format: "esm", codeSplitting: false },
  logLevel: "warn",
});
const viewer = dirname(fileURLToPath(import.meta.resolve("@golden-flows/viewer")));
cpSync(viewer, join(out, "viewer"), { recursive: true, filter: (path) => !path.endsWith(".map") });
writeAbout({
  out,
  name: "golden-flows",
  description: "Records what an app looks like, journey by journey, and shows what changed.",
  keywords: ["flutter", "screenshots", "visual-regression", "testing", "agents"],
  readme: "packages/cli/README.md",
});

const { trial, folder } = unpacked(out);
try {
  const command = join(folder, "golden-flows.js");
  const said = execFileSync(process.execPath, [command, "--version"], { encoding: "utf8" }).trim();
  if (said !== version) throw new Error(`It says it is version "${said}", not ${version}.`);
  writeFileSync(join(trial, "golden-flows.json"), '{ "project": "trial", "title": "Trial" }');
  const server = spawn(process.execPath, [command, "serve", "--port", "0"], { cwd: trial });
  try {
    const address = await new Promise<string>((done, failed) => {
      server.stdout.on("data", (text: Buffer) => {
        const found = /http:\S+/.exec(text.toString())?.[0];
        if (found !== undefined) done(found);
      });
      server.on("exit", (code) => failed(new Error(`serve stopped with ${code}.`)));
    });
    const page = await (await fetch(address)).text();
    const script = /src="\.\/([^"]+\.js)"/.exec(page)?.[1];
    if (script === undefined || !(await fetch(address + script)).ok) {
      throw new Error("It doesn't have the viewer inside.");
    }
  } finally {
    server.kill();
  }
} finally {
  rmSync(trial, { recursive: true, force: true });
}
console.log(`${out} is ready for npm, version ${version}.`);
