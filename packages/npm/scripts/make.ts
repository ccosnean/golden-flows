// Makes the package `goldenflows` for npm in out/: one file with everything inside, next to the viewer and
// the function of a site. Then it tries it the way it is installed.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = fileURLToPath(new URL("..", import.meta.url));
const top = join(root, "../..");
const out = join(root, "out");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  version: string;
};
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

await build({
  input: join(root, "src/goldenflows.ts"),
  platform: "node",
  output: { file: join(out, "goldenflows.js"), format: "esm", codeSplitting: false },
  logLevel: "warn",
});
const folderOf = (name: string): string => dirname(fileURLToPath(import.meta.resolve(name)));
cpSync(folderOf("@goldenflows/viewer"), join(out, "viewer"), {
  recursive: true,
  filter: (path) => !path.endsWith(".map"),
});
cpSync(join(folderOf("@goldenflows/gateway/package.json"), "dist"), join(out, "gateway"), {
  recursive: true,
});
const manifest = {
  name: "goldenflows",
  version,
  description: "Records what an app looks like, journey by journey, and shows what changed.",
  keywords: ["flutter", "screenshots", "visual-regression", "testing", "agents", "firebase"],
  license: "MIT",
  homepage: "https://goldenflows.web.app",
  repository: { type: "git", url: "git+https://github.com/ccosnean/golden-flows.git" },
  bugs: "https://github.com/ccosnean/golden-flows/issues",
  type: "module",
  bin: { goldenflows: "goldenflows.js" },
  engines: { node: ">=22.18.0" },
};
writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
cpSync(join(top, "packages/cli/README.md"), join(out, "README.md"));
cpSync(join(top, "LICENSE"), join(out, "LICENSE"));

// What people get: packed, and unpacked far from this repo.
const trial = realpathSync(mkdtempSync(join(tmpdir(), "goldenflows-npm-")));
try {
  execFileSync("npm", ["pack", "--pack-destination", trial], { cwd: out, stdio: "pipe" });
  execFileSync("tar", ["-xzf", join(trial, `goldenflows-${version}.tgz`), "-C", trial]);
  const command = join(trial, "package/goldenflows.js");
  const said = execFileSync(process.execPath, [command, "--version"], { encoding: "utf8" }).trim();
  if (said !== version) throw new Error(`It says it is version "${said}", not ${version}.`);

  writeFileSync(join(trial, "goldenflows.json"), '{ "project": "trial", "title": "Trial" }');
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

  // Nothing is set up here, so it has to say so before it sends anything anywhere.
  const { status, stderr } = spawnSync(process.execPath, [command, "host", "deploy"], {
    cwd: trial,
    encoding: "utf8",
  });
  if (status !== 1 || !stderr.includes("run setup again")) {
    throw new Error(`host deploy without site.json ended with ${status}: ${stderr}`);
  }
} finally {
  rmSync(trial, { recursive: true, force: true });
}
console.log(`${out} is ready for npm, version ${version}.`);
