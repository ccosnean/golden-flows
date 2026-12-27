// Usage: node scripts/prepare.ts [site.json]
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEPLOYED, prepare, readSite } from "./site.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
try {
  const site = readSite(resolve(root, process.argv[2] ?? "site.json"));
  prepare(site, resolve(root, "out"));
  console.log(
    "Ready. Next:\n  cd deploy/firebase/out\n" +
      "  pnpm --filter @golden-flows/deploy-firebase exec firebase deploy \\\n" +
      `    --config "$PWD/firebase.json" --project ${site.project} --only ${DEPLOYED}`,
  );
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
