import { paths } from "@golden-flows/core";
import { BucketStore } from "@golden-flows/store";
import { Failure } from "./failure.ts";
import type { Project } from "./project.ts";

const TIMEOUT_MS = 20_000;

/**
 * Checks that a visitor without a login gets nothing from the site, after something was published to
 * it. A site that is open shows up as a publish that failed, not as a surprise months later.
 */
export async function checkClosed({ config, store }: Project): Promise<void> {
  if (config.site === undefined || !(store instanceof BucketStore)) return;
  const site = config.site.endsWith("/") ? config.site : `${config.site}/`;
  for (const path of ["", `data/${paths.index("main")}`]) {
    const address = new URL(path, site).href;
    const response = await fetch(address, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch((error: Error) => {
      throw new Failure(`Published, but ${address} can't be reached: ${error.message}`);
    });
    await response.body?.cancel();
    if (response.ok) {
      throw new Failure(
        `Published, but ${address} is open: it answered ${response.status} to a visitor who isn't ` +
          "signed in. Close the site first, then look at how it is hosted.",
      );
    }
  }
}
