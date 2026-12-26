// Usage: node scripts/connect.ts <owner>/<repo> [--folder <name>] [--yes]
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { asker } from "./ask.ts";
import { connect, folderOf } from "./connection.ts";
import { readSite } from "./site.ts";
import { start } from "./start.ts";

const usage = `Usage: pnpm --filter @golden-flows/deploy-firebase connect <owner>/<repo>
  --folder <name>   where its flows are, in the bucket and on the site (the name of the repository)
  --yes             do it. Without it, it only looks and says what is missing`;

const root = fileURLToPath(new URL("..", import.meta.url));

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { folder: { type: "string" }, yes: { type: "boolean", default: false } },
  });
  const [repo] = positionals;
  if (repo === undefined || positionals.length > 1) throw new Error(usage);
  const file = join(root, "site.json");
  if (!existsSync(file)) throw new Error("There is no site.json yet. Run set-up first.");
  const site = readSite(file);
  const { folder = folderOf(repo), yes } = values;
  const missing = await connect(
    site,
    { repo, folder },
    {
      run: (tool, ...args) => start(tool, tool === "gcloud" ? [...args, "--quiet"] : args, root),
      ask: asker(site.project),
      say: (line) => console.log(line),
      pause: () => wait(4000),
    },
    yes,
  );
  if (missing > 0 && !yes) {
    console.log(`\n${missing} missing (+). Nothing was changed. Add --yes to do it.`);
  } else {
    console.log(`
Ready. In ${repo}:
  - golden-flows init --tool ccosnean/golden-flows writes the workflows. Commit them.
  - Put this in golden-flows.json: "site": "https://${site.site}.web.app/${folder}/"
  - Start flows-main once by hand: gh workflow run flows-main.yml --repo ${repo}`);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
