#!/usr/bin/env node
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../dist/main.js";
import { folderViewer } from "../dist/viewer.js";

process.exitCode = await main(process.argv.slice(2), () =>
  folderViewer(dirname(fileURLToPath(import.meta.resolve("@golden-flows/viewer")))),
);
