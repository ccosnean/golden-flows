#!/usr/bin/env node
// `golden-flows-host`: the shared site on a Firebase project of your own.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import manifest from "../package.json" with { type: "json" };
import { deploy } from "./deploy.ts";
import { firebase, show } from "./firebase.ts";
import { setUpFrom } from "./set_up.ts";

const help = `The flows of your apps, on a site in your own Firebase project.

  golden-flows-host login                      sign in to Firebase. It also needs: gcloud auth login
  golden-flows-host set-up <project> --owner <address>
                                               what the project is missing. With --yes it makes that
  golden-flows-host deploy                     put the site there, or this version of it
      --only hosting,functions,storage         without the rules of a database that an app uses too

Run it in a folder only for the site: set-up writes site.json there, and deploy reads it.
golden-flows-host set-up, without anything else, lists its options.
The guide: https://github.com/ccosnean/golden-flows/blob/main/deploy/firebase/README.md`;

try {
  const [command, ...args] = process.argv.slice(2);
  const root = process.cwd();
  // In the package the function lies next to this file. In the repo it is where it was built.
  const packed = fileURLToPath(new URL("gateway", import.meta.url));
  if (command === "set-up") {
    await setUpFrom(args, root);
  } else if (command === "deploy") {
    const { values } = parseArgs({ args, options: { only: { type: "string" } } });
    await deploy({
      root,
      show,
      ...(existsSync(packed) && { gateway: packed }),
      ...(values.only !== undefined && { only: values.only }),
    });
  } else if (command === "login") {
    process.exitCode = (await show(process.execPath, [firebase(), "login", ...args], root)).code;
  } else if (command === "--version") {
    console.log(manifest.version);
  } else {
    console.log(help);
    process.exitCode = command === undefined || command === "--help" ? 0 : 2;
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
