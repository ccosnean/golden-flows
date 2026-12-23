// Writes src/generated from the schemas in spec/schema: their TypeScript types, and the schemas
// themselves as a module, so core needs no file access and works in a browser.
//
// Usage: node scripts/generate.ts [--check]   (--check fails when the files are out of date)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compile, type JSONSchema } from "json-schema-to-typescript";

const schemaDir = fileURLToPath(new URL("../../../spec/schema/", import.meta.url));
const outDir = fileURLToPath(new URL("../src/generated/", import.meta.url));
const banner = "// Generated from spec/schema by `pnpm generate`. Do not edit.\n";

const outputs = new Map<string, string>();
const schemas: string[] = [];
for (const file of readdirSync(schemaDir).sort()) {
  const name = file.replace(".schema.json", "");
  const source = readFileSync(schemaDir + file, "utf8");
  const types = await compile(JSON.parse(source) as JSONSchema, name, {
    bannerComment: banner,
    additionalProperties: false,
    ignoreMinAndMaxItems: true,
  });
  outputs.set(`${name}.ts`, types);
  schemas.push(
    `export const ${name}Schema: Schema = ${JSON.stringify(JSON.parse(source), null, 2)};`,
  );
}
outputs.set(
  "schemas.ts",
  `${banner}import type { Schema } from "../schema.ts";\n\n${schemas.join("\n\n")}\n`,
);

const current = (file: string): string | undefined => {
  try {
    return readFileSync(outDir + file, "utf8");
  } catch {
    return undefined;
  }
};
const stale = [...outputs].filter(([file, content]) => current(file) !== content);

if (process.argv.includes("--check")) {
  if (stale.length > 0) {
    const files = stale.map(([file]) => `src/generated/${file}`).join(", ");
    console.error(`Out of date: ${files}. Run: pnpm --filter @golden-flows/core generate`);
    process.exit(1);
  }
} else {
  for (const [file, content] of stale) writeFileSync(outDir + file, content);
  console.log(`${stale.length} of ${outputs.size} generated files changed.`);
}
