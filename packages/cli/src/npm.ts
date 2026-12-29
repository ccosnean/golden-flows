#!/usr/bin/env node
// Where the package on npm starts. The viewer lies next to it.
import { fileURLToPath } from "node:url";
import { main } from "./main.ts";
import { folderViewer } from "./viewer.ts";

process.exitCode = await main(process.argv.slice(2), () =>
  folderViewer(fileURLToPath(new URL("viewer", import.meta.url))),
);
