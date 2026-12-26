// Usage: node scripts/set_up.ts <project> --support-email <you@…> [--allow <rule>]… [--yes]
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { readSite } from "./site.ts";
import { setUp, type Tools } from "./steps.ts";

const usage = `Usage: pnpm --filter @golden-flows/deploy-firebase set-up <project> --support-email <address>
  --allow <rule>       who may sign in: '*@example.com' or robin@example.com. As often as you like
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

/** Runs a program, and says what it said when it fails. */
async function start(program: string, args: string[], cwd = root): Promise<string> {
  try {
    const options = { cwd, maxBuffer: 64 * 1024 * 1024 };
    return (await promisify(execFile)(program, args, options)).stdout;
  } catch (error) {
    const {
      code,
      stderr = "",
      stdout = "",
    } = error as {
      code?: unknown;
      stderr?: string;
      stdout?: string;
    };
    if (code === "ENOENT") {
      throw new Error("gcloud isn't installed: https://cloud.google.com/sdk/docs/install");
    }
    throw new Error((stderr.trim() || stdout.trim() || (error as Error).message).slice(-2000));
  }
}

const run: Tools["run"] = (tool, ...args) =>
  tool === "gcloud"
    ? start("gcloud", [...args, "--quiet"])
    : start(process.execPath, [firebase, ...args, "--non-interactive"]);

const tools = (project: string): Tools => ({
  run,
  ask: async (method, url, body) => {
    const token = (await run("gcloud", "auth", "print-access-token")).trim();
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Goog-User-Project": project,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error(`${response.status} ${(await response.text()).slice(0, 500)}`);
    return response.json();
  },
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
  const { region, title, allow, yes, bucket = `${project}-flows`, site = project } = values;
  const missing = await setUp(
    { project, region, bucket, site, title, supportEmail, allow },
    tools(project),
    yes,
  );
  if (missing > 0 && !yes) {
    console.log(`\n${missing} missing (+). Nothing was changed. Add --yes to do it.`);
  } else {
    console.log("\nReady. Next, deploy it: see README.md.");
    if (allow.length === 0) console.log("Without a rule nobody can sign in: add one with --allow.");
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
