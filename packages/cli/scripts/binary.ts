// Makes one file that runs without Node, for the computer this runs on: Node itself with the CLI and
// the viewer inside. Then it tries it, so a broken one is never handed out.
import { execFileSync, spawn } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inject } from "postject";
import { build } from "rolldown";
import { version } from "../src/version.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const viewer = dirname(fileURLToPath(import.meta.resolve("@golden-flows/viewer")));
const out = join(root, "binary");
const file = join(out, process.platform === "win32" ? "golden-flows.exe" : "golden-flows");
const mac = process.platform === "darwin";
// Node looks for this mark to know that something was put inside.
const FUSE = "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2";

rmSync(out, { recursive: true, force: true });
mkdirSync(out);

const bundle = join(out, "bundle.cjs");
await build({
  input: join(root, "src/binary.ts"),
  platform: "node",
  output: { file: bundle, format: "cjs", codeSplitting: false },
  logLevel: "warn",
});

const assets = Object.fromEntries(
  readdirSync(viewer, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith(".map"))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => [path.slice(viewer.length + 1).replaceAll("\\", "/"), path]),
);
const config = join(out, "sea.json");
const blob = join(out, "sea.blob");
writeFileSync(
  config,
  JSON.stringify({ main: bundle, output: blob, assets, disableExperimentalSEAWarning: true }),
);
execFileSync(process.execPath, ["--experimental-sea-config", config], { stdio: "pipe" });

copyFileSync(process.execPath, file);
chmodSync(file, 0o755);
// A Mac runs only what is signed as it is now.
if (mac) execFileSync("codesign", ["--remove-signature", file]);
await inject(file, "NODE_SEA_BLOB", readFileSync(blob), {
  sentinelFuse: FUSE,
  ...(mac && { machoSegmentName: "NODE_SEA" }),
});
if (mac) execFileSync("codesign", ["--sign", "-", file], { stdio: "pipe" });
for (const temporary of [bundle, config, blob]) rmSync(temporary);

// It has to work far from this repo, where there is no Node to help it.
const project = join(out, "trial");
mkdirSync(project);
try {
  writeFileSync(join(project, "golden-flows.json"), '{ "project": "trial", "title": "Trial" }');
  const env = { PATH: "/usr/bin:/bin" };
  const said = execFileSync(file, ["--version"], { cwd: project, env, encoding: "utf8" }).trim();
  if (said !== version) throw new Error(`It says it is version "${said}", not ${version}.`);
  const server = spawn(file, ["serve", "--port", "0"], { cwd: project, env });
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
  rmSync(project, { recursive: true, force: true });
}
console.log(`${file} works on ${process.platform}-${process.arch}.`);
