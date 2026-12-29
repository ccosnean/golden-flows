import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { asker } from "./ask.ts";
import { firebase } from "./firebase.ts";
import { readSite } from "./site.ts";
import { start } from "./start.ts";
import { setUp, type Tools } from "./steps.ts";

const usage = `Usage: golden-flows-host set-up <project> --owner <address>
  --support-email <address>  Google shows it to whoever signs in (the first owner). Yours, or a group's you manage
  --allow <rule>       who may sign in: '*@example.com' or robin@example.com. As often as you like
  --owner <address>    who changes settings and makes keys: you, to begin with. As often as you like
  --region <region>    where everything is (europe-west1). The database can't move later
  --bucket <name>      (<project>-flows)
  --site <name>        the address: <name>.web.app (<project>)
  --title <text>       what the sign-in page says (Our flows)
  --yes                do it. Without it, it only looks and says what is missing`;

const tools = (project: string, root: string): Tools => ({
  run: (tool, ...args) =>
    tool === "gcloud"
      ? start("gcloud", [...args, "--quiet"], root)
      : start(process.execPath, [firebase(), ...args, "--non-interactive"], root),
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
    await start(process.execPath, [firebase(), ...deploy], folder);
  },
  readSite: () => {
    const file = join(root, "site.json");
    return existsSync(file) ? readSite(file) : undefined;
  },
  writeSite: (site) => writeFileSync(join(root, "site.json"), `${JSON.stringify(site, null, 2)}\n`),
  say: (line) => console.log(line),
});

/** Looks what a Firebase project is missing, and makes it with `--yes`. `root` gets `site.json`. */
export async function setUpFrom(args: readonly string[], root: string): Promise<void> {
  const { values, positionals } = parseArgs({
    args: [...args],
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
  const supportEmail = values["support-email"] ?? values.owner[0];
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
    tools(project, root),
    yes,
  );
  if (missing > 0 && !yes) {
    console.log(`\n${missing} missing (+). Nothing was changed. Add --yes to do it.`);
  } else {
    console.log("\nReady. Next, put the site there: golden-flows-host deploy");
    if (allow.length + owners.length === 0) {
      console.log("Nobody can sign in without a rule or being an owner: add --owner, --allow.");
    }
  }
}
