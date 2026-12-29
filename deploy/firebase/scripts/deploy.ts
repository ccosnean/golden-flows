import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { firebase, type Show } from "./firebase.ts";
import { DEPLOYED, prepare, readSite } from "./site.ts";

export interface Deploy {
  /** The folder with `site.json`. What is deployed is put together in `out` there. */
  readonly root: string;
  /** The function, when it isn't the one this repo builds. */
  readonly gateway?: string;
  /** Leaves parts out, such as the rules of a database that an app uses too. */
  readonly only?: string;
  readonly show: Show;
}

/** What set-up and the tests of this repo put in `out`. */
const OURS = ["sign-in", "emulators", "home"];

/** Puts the site together from its settings, and sends it to Firebase. */
export async function deploy({ root, gateway, only = DEPLOYED, show }: Deploy): Promise<void> {
  const parts = only.split(",");
  const unknown = parts.filter((part) => !DEPLOYED.split(",").includes(part));
  if (unknown.length > 0) {
    throw new Error(`--only ${unknown.join(",")} is not a part of the site. They are ${DEPLOYED}.`);
  }
  const site = readSite(join(root, "site.json"));
  const out = resolve(root, "out");
  // Whatever is in that folder is replaced, so it has to be ours.
  if (existsSync(out) && !existsSync(join(out, "functions/settings.json"))) {
    const others = readdirSync(out).filter((name) => !OURS.includes(name));
    if (others.length > 0) {
      throw new Error(
        `${out} has files that aren't of the site (${others[0]}), and they would be lost. ` +
          "Run this in a folder only for the site, with its site.json.",
      );
    }
  }
  prepare(site, out, undefined, gateway);

  const functions = join(out, "functions");
  // Firebase starts the function on this computer once, to see what it is.
  const install = ["install", "--omit=dev", "--no-audit", "--no-fund"];
  const { code } = await show("npm", install, functions);
  if (code !== 0) throw new Error("npm couldn't install what the function needs. See above.");

  const about = ["--project", site.project, "--non-interactive"];
  const config = ["--config", join(out, "firebase.json")];
  const send = () =>
    show(process.execPath, [firebase(), "deploy", ...config, ...about, "--only", only], out);
  let sent = await send();
  // The first time, Firebase wants to know how long to keep old builds, and stops before the address works.
  if (sent.code !== 0 && /could not set up cleanup policy/i.test(sent.said)) {
    console.log("\nOld builds of the function are kept for 3 days. Now the rest:\n");
    const policy = ["functions:artifacts:setpolicy", "--location", site.region, "--days", "3"];
    await show(process.execPath, [firebase(), ...policy, "--force", ...about], out);
    sent = await send();
  }
  if (sent.code !== 0) throw new Error("Firebase didn't take it. It says why above.");
  console.log(`\nThe site is at https://${site.site}.web.app`);
}
