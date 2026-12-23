// Puts what `integrations` has for other projects into the CLI, which is one file without any others
// next to it: the workflows for GitHub, and the instructions for agents. `--check` only says whether that was done.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const integrations = fileURLToPath(new URL("../../../integrations/", import.meta.url));
const from = `${integrations}github/workflows/`;
const out = fileURLToPath(new URL("../src/generated/", import.meta.url));
const templates = Object.fromEntries(
  readdirSync(from)
    .sort()
    .map((name) => [name, readFileSync(from + name, "utf8")]),
);
const instructions = readFileSync(`${integrations}agents/instructions.md`, "utf8");
const content =
  "// Made by scripts/generate.ts from what is in integrations/. Change it there.\n\n" +
  `export const workflows: Readonly<Record<string, string>> = ${JSON.stringify(templates, null, 2)};\n\n` +
  `export const instructions = ${JSON.stringify(instructions)};\n`;

const file = `${out}integrations.ts`;
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== content) {
    console.error(
      "src/generated/integrations.ts is out of date. Run: pnpm --filter @golden-flows/cli generate",
    );
    process.exit(1);
  }
} else {
  mkdirSync(out, { recursive: true });
  writeFileSync(file, content);
}
