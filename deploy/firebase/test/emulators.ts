// Runs the whole site on this computer, on Firebase's own emulators, and tests it as a visitor would.
// Nothing here can reach the cloud. With --keep it stays open, to look at it.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepare } from "../scripts/site.ts";
import { site } from "./sample_site.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "out/emulators");
prepare(site, out, "http://127.0.0.1:5402");
// Where the function runs, Firebase installs what it needs. Here that is installed already.
symlinkSync(join(root, "node_modules"), join(out, "functions/node_modules"));

const manifest = createRequire(import.meta.url).resolve("firebase-tools/package.json");
const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin: { firebase: string } };
const keep = process.argv.includes("--keep");
// A home of its own, so no emulator finds the account or the credentials of whoever runs this.
const home = join(root, "out/home");
mkdirSync(home, { recursive: true });
const quoted = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`;
const tests = `cd ${quoted(root)} && HOME=${quoted(homedir())} pnpm exec playwright test`;
const { status } = spawnSync(
  process.execPath,
  [
    join(dirname(manifest), bin.firebase),
    ...(keep ? ["emulators:start"] : ["emulators:exec", tests]),
    "--project",
    site.project,
    "--only",
    "hosting,functions,auth,storage,firestore",
  ],
  {
    cwd: out,
    stdio: "inherit",
    env: {
      ...process.env,
      HOME: home,
      XDG_CONFIG_HOME: home,
      GOOGLE_APPLICATION_CREDENTIALS: undefined,
      FIREBASE_TOKEN: undefined,
      FIREBASE_EMULATORS_PATH:
        process.env["FIREBASE_EMULATORS_PATH"] ?? join(homedir(), ".cache/firebase/emulators"),
    },
  },
);
process.exitCode = status ?? 1;
