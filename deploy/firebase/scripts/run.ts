// `goldenflows host` in this repo, with the function that `pnpm build` made.
import { host } from "./host.ts";

process.exitCode = await host(process.argv.slice(2));
