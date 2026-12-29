// Records the demo's flows into .goldenflows/recording and checks that they follow the format.
// With --check it records into a temporary folder instead and removes it.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { goldenFlows, record } from "./run.ts";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const checkOnly = process.argv.includes("--check");
const out = checkOnly
  ? await mkdtemp(join(tmpdir(), "goldenflows-"))
  : join(cwd, ".goldenflows/recording");

try {
  if (!checkOnly) await rm(out, { recursive: true, force: true });
  await record(out, { cwd });
  await goldenFlows(["validate", out], { cwd });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (checkOnly) await rm(out, { recursive: true, force: true });
}
