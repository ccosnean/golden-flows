// Usage: node scripts/set_up.ts <project> --support-email <you@…> [--allow <rule>]… [--yes]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { asker } from "./ask.ts";
import { readSite } from "./site.ts";
import { start } from "./start.ts";
import { setUp, type Tools } from "./steps.ts";

const usage = `Usage: pnpm --filter @golden-flows/deploy-firebase set-up <project> --support-email <address>
  --allow <rule>       who may sign in: '*@example.com' or robin@example.com. As often as you like
  --owner <address>    who changes settings and makes keys: you, to begin with. As often as you like
  --region <region>    where everything is (europe-west1). The database can't move later
  --bucket <name>      (<project>-flows)
  --site <name>        the address: <name>.web.app (<project>)
  --title <text>       what the sign-in page says (Our flows)
  --yes                do it. Without it, it only looks and says what is missing`;

const root = fileURLToPath(new URL("..", import.meta.url));
const siteFile = join(root, "site.json");
const manifest = createRequire(import.meta.url).resolve("firebase-tools/package.json");
const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin: { firebase: string } };
const firebase = join(dirname(manifest), bin.firebase);

const run: Tools["run"] = (tool, ...args) =>
  tool === "gcloud"
    ? start("gcloud", [...args, "--quiet"], root)
    : start(process.execPath, [firebase, ...args, "--non-interactive"], root);

const tools = (project: string): Tools => ({
  run,
  ask: asker(project),
  turnOnGoogle: async ({ project: id, title, supportEmail }) => {
    const folder = join(root, "out/sign-in");
    mkdirSync(folder, { recursive: true });
    const googleSignIn = {
      // Google takes both or neither.
      oAuthBrandDisplayName: title,
      supportEmail,
      authorizedRedirectUris: [`https://${id}.firebaseapp.com/__/auth/handler`],
    };
    const config = { auth: { providers: { googleSignIn } } };
    writeFileSync(join(folder, "firebase.json"), JSON.stringify(config));
    const deploy = ["deploy", "--only", "auth", "--project", id, "--non-interactive"];
    await start(process.execPath, [firebase, ...deploy], folder);
  },
  readSite: () => (existsSync(siteFile) ? readSite(siteFile) : undefined),
  writeSite: (site) => writeFileSync(siteFile, `${JSON.stringify(site, null, 2)}\n`),
  say: (line) => console.log(line),
});

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "support-email": { type: "string" },
      allow: { type: "string", multiple: true, default: [] },
      owner: { type: "string", multiple: true, default: [] },
      region: { type: "string", default: "europe-west1" },
      bucket: { type: "string" },
      site: { type: "string" },
      title: { type: "string", default: "Our flows" },
      yes: { type: "boolean", default: false },
    },
  });
  const [project] = positionals;
  const supportEmail = values["support-email"];
  if (project === undefined || positionals.length > 1 || supportEmail === undefined) {
    throw new Error(usage);
  }
  const {
    region,
    title,
    allow,
    owner: owners,
    yes,
    bucket = `${project}-flows`,
    site = project,
  } = values;
  const missing = await setUp(
    { project, region, bucket, site, title, supportEmail, allow, owners },
    tools(project),
    yes,
  );
  if (missing > 0 && !yes) {
    console.log(`\n${missing} missing (+). Nothing was changed. Add --yes to do it.`);
  } else {
    console.log("\nReady. Next, deploy it: see README.md.");
    if (allow.length + owners.length === 0) {
      console.log("Nobody can sign in without a rule or being an owner: add --owner, --allow.");
    }
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
