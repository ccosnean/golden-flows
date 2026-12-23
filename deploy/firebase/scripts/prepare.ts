// Usage: node scripts/prepare.ts [site.json]
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prepare, readSite } from "./site.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
try {
  const site = readSite(resolve(root, process.argv[2] ?? "site.json"));
  prepare(site, resolve(root, "out"));
  console.log(
    "Ready in deploy/firebase/out. From there:\n" +
      `  firebase deploy --project ${site.project} --only hosting,functions`,
  );
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
