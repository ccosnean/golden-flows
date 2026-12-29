// Gives the demo a history to look at: records the shop as it was after each change in versions.ts
// and as pull requests would make it, and builds every recording into .goldenflows/store, the way CI
// does.
//
// With --check it only looks whether every one of them can still be made from today's code.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { type App, type Recorded, Repo, sideBySide, Workshop } from "./apps.ts";
import { practices } from "./practices.ts";
import type { Shared } from "./publish.ts";
import { type Change, changes, github, type PullRequest, pulls, site } from "./versions.ts";

const store = fileURLToPath(new URL("../.goldenflows/store", import.meta.url));
const shop = fileURLToPath(new URL("../.goldenflows/shop", import.meta.url));
const extra = fileURLToPath(new URL("public", import.meta.url));
const workshop = await Workshop.open();

function startOf({ number, from }: PullRequest): number {
  const version = changes.findIndex(({ message }) => message === from);
  if (version < 0) throw new Error(`tool/versions.ts, pull request ${number}: no change "${from}"`);
  return version;
}

const appOf = (work: Change | PullRequest): Promise<App> =>
  "number" in work
    ? workshop.appWith(work, `Pull request ${work.number}`, startOf(work))
    : workshop.appAt(changes.indexOf(work));

async function make(): Promise<void> {
  const made = new Map<Change | PullRequest, App & { readonly recorded: Recorded }>();
  await sideBySide(
    [...changes, ...pulls].map((work) => async () => {
      const app = await appOf(work);
      const recorded = await workshop.record(app);
      if (!recorded.complete) throw new Error(`Some flows failed in: ${nameOf(work)}`);
      made.set(work, { ...app, recorded });
      console.log(`Recorded: ${nameOf(work)}`);
    }),
  );
  const find = (work: Change | PullRequest) => {
    const app = made.get(work);
    if (app === undefined) throw new Error(`${nameOf(work)} was not recorded.`);
    return app;
  };

  await rm(store, { recursive: true, force: true });
  const repo = await Repo.create(workshop.place("repo"), store, { url: github, site, extra });
  const shared: Shared["pulls"][number][] = [];
  /** The description of a pull request, with the report in it, as the workflow on GitHub writes it. */
  const described = async (number: number): Promise<string> =>
    repo.cli(["report", `${number}`, "--description", `${repo.folder}-${number}.md`]);
  let last = "";
  for (const [version, change] of changes.entries()) {
    const app = find(change);
    const recordings = [app.recorded.folder];
    const [, title = "", number] = /^(.*) \(#(\d+)\)$/.exec(change.message) ?? [];
    // The newest change was a pull request someone could look at before it was merged.
    if (version === changes.length - 1) {
      await repo.pullRequest(app, recordings, { ...change, title, number: Number(number) });
    }
    await repo.commit(app, change);
    const commit = (await repo.git(["rev-parse", "HEAD"])).trim();
    if (number !== undefined) {
      const seen = `[See what it changed](${site}#/changes?from=${last.slice(0, 10)}&to=${commit.slice(0, 10)})`;
      const body = version === changes.length - 1 ? await described(Number(number)) : seen;
      shared.push({ number: Number(number), title, body, head: commit, from: last, merged: true });
    }
    last = commit;
    await repo.cli(["build", ...recordings, "--complete"]);
    if (change.tag !== undefined) {
      await repo.git(["tag", change.tag]);
      await repo.cli(["release", change.tag, ...(change.live ? ["--live"] : [])]);
    }
    for (const pull of pulls.filter((one) => startOf(one) === version)) {
      const its = find(pull);
      await repo.pullRequest(its, [its.recorded.folder], pull);
      const { number, title } = pull;
      const head = (await repo.git(["rev-parse", `work-${number}`])).trim();
      shared.push({
        number,
        title,
        body: await described(number),
        head,
        from: commit,
        merged: false,
      });
    }
  }
  await rm(shop, { recursive: true, force: true });
  await mkdir(shop, { recursive: true });
  await repo.git(["bundle", "create", "--quiet", `${shop}/repo.bundle`, "--all"]);
  const all: Shared = {
    main: last,
    pulls: shared.sort((a, b) => a.number - b.number),
  };
  await writeFile(`${shop}/pulls.json`, `${JSON.stringify(all, null, 2)}\n`);
  console.log(
    `${changes.length} versions and ${pulls.length} open pull requests are in .goldenflows/store. See them: pnpm demo`,
  );
}

const nameOf = (work: Change | PullRequest): string =>
  "number" in work ? `${work.title} (#${work.number})` : work.message;

try {
  if (process.argv.includes("--check")) {
    for (const work of [...changes, ...pulls]) await appOf(work);
    for (const { title, work } of practices) await workshop.appWith(work, title);
  } else {
    await make();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await workshop.close();
}
