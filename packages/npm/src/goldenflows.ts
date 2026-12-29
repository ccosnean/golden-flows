#!/usr/bin/env node
// Where the package `goldenflows` on npm starts: the command, and `goldenflows host`. The viewer and the
// function of a site lie next to it.
import { fileURLToPath } from "node:url";
import { main } from "@goldenflows/cli/main";
import { folderViewer } from "@goldenflows/cli/viewer";
import { host } from "@goldenflows/deploy-firebase/host";

const beside = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const args = process.argv.slice(2);

process.exitCode =
  args[0] === "host"
    ? await host(args.slice(1), beside("gateway"))
    : await main(args, () => folderViewer(beside("viewer")));
