// Fails when the JavaScript of the first load is over its budget.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BUDGET_KB = 150;
const assets = fileURLToPath(new URL("../dist/assets/", import.meta.url));

const bytes = readdirSync(assets)
  .filter((file) => file.endsWith(".js"))
  .reduce((sum, file) => sum + gzipSync(readFileSync(assets + file)).length, 0);
const size = bytes / 1024;
console.log(`JavaScript: ${size.toFixed(1)} KB compressed, of ${BUDGET_KB} KB.`);
if (size > BUDGET_KB) {
  console.error("Over the budget. Load what the first page doesn't need later, or drop it.");
  process.exit(1);
}
