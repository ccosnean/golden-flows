// Puts the made-up history on GitHub, with its pull requests, so the links of the demo lead somewhere.
// Run history.ts first. Without --yes it only says what it would do.
//
//   gh repo create <owner>/<name> --private      once, and empty
//   node tool/publish.ts --yes
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { run } from "./run.ts";
import { changes, github } from "./versions.ts";

/** What history.ts leaves for this, next to the repo itself. */
export interface Shared {
  /** The newest commit of the main branch. */
  readonly main: string;
  readonly pulls: readonly {
    readonly number: number;
    readonly title: string;
    readonly body: string;
    readonly head: string;
    /** The commit of the main branch that it started from. */
    readonly from: string;
    readonly merged: boolean;
  }[];
}

interface OnGitHub {
  readonly number: number;
  readonly title: string;
  readonly state: "OPEN" | "MERGED" | "CLOSED";
}

const shop = fileURLToPath(new URL("../.goldenflows/shop", import.meta.url));
const name = github.replace("https://github.com/", "");

export async function publish(go: boolean): Promise<void> {
  const shared = await readFile(join(shop, "pulls.json"), "utf8").catch(() => {
    throw new Error(
      "The history isn't made yet. Run: pnpm --filter @goldenflows/flutter-demo history",
    );
  });
  const { main, pulls } = JSON.parse(shared) as Shared;
  const folder = await mkdtemp(join(tmpdir(), "goldenflows-shop-"));
  const options = { cwd: folder, quiet: true };
  const git = (...args: string[]): Promise<string> => run("git", args, options);
  const gh = (...args: string[]): Promise<string> => run("gh", args, options);
  const list = async (): Promise<OnGitHub[]> =>
    JSON.parse(
      await gh(
        ...["pr", "list", "--repo", name, "--state", "all", "--limit", "200"],
        ...["--json", "number,title,state"],
      ),
    ) as OnGitHub[];
  try {
    const known = await list().catch((error: unknown) => {
      throw new Error(
        `Can't read ${github}. Make it first: gh repo create ${name} --private\n${error}`,
      );
    });
    // The numbers are in the links, so they have to be the same. Anything else there is somebody's own.
    for (const { number, title } of known) {
      const ours = pulls.find((pull) => pull.number === number);
      if (ours?.title !== title) {
        throw new Error(
          `Pull request ${number} on GitHub is "${title}", and here it is ${ours ? `"${ours.title}"` : "not known"}. ` +
            "Nothing was changed. The demo needs a repository of its own, with nothing else in it.",
        );
      }
    }
    const missing = pulls.filter(({ number }) => !known.some((one) => one.number === number));
    console.log(`${github}: ${known.length} pull requests are there, ${missing.length} are new.`);
    if (!go) return console.log("Nothing was changed. To do it: --yes");

    await git("clone", "--quiet", "--mirror", join(shop, "repo.bundle"), ".");
    await git("remote", "set-url", "origin", `${github}.git`);
    await git("config", "remote.origin.mirror", "false");
    const push = (commit: string, branch: string): Promise<string> =>
      git("push", "--quiet", "--force", "origin", `${commit}:refs/heads/${branch}`);
    const branchOf = (number: number): string => `work-${number}`;

    for (const { number, title, body, head, from, merged } of pulls) {
      const there = known.find((one) => one.number === number);
      // It is merged when the main branch gets its commit. Until then that has to be without it.
      const toMerge = merged && there?.state !== "MERGED";
      if (toMerge) await push(from, "main");
      else if (there === undefined) await push(main, "main");
      if (toMerge || !merged) await push(head, branchOf(number));
      const text = join(folder, "body.md");
      await writeFile(text, body);
      if (there === undefined) {
        const made = await gh(
          ...["pr", "create", "--repo", name, "--base", "main", "--head", branchOf(number)],
          ...["--title", title, "--body-file", text],
        );
        if (!made.trim().endsWith(`/pull/${number}`)) {
          throw new Error(`This should have been pull request ${number}: ${made.trim()}`);
        }
      } else {
        await gh("pr", "edit", `${number}`, "--repo", name, "--body-file", text);
      }
      if (toMerge) {
        await push(head, "main");
        await until(async () =>
          (await list()).some((one) => one.number === number && one.state === "MERGED"),
        );
      }
      console.log(`${merged ? "Merged" : "Open"}: ${title} (#${number})`);
    }
    await push(main, "main");
    const tags = changes.flatMap(({ tag }) => (tag === undefined ? [] : [`refs/tags/${tag}`]));
    await git("push", "--quiet", "--force", "origin", ...tags);
    console.log(`Done: ${github}`);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** GitHub sees some seconds later that a pull request was merged. */
async function until(done: () => Promise<boolean>): Promise<void> {
  for (let tries = 30; tries > 0; tries--) {
    if (await done()) return;
    await wait(2000);
  }
  throw new Error("GitHub doesn't call it merged after a minute. Run this again to go on.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await publish(process.argv.includes("--yes"));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
