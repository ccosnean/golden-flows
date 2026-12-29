import { spawn } from "node:child_process";
import type { Build } from "@goldenflows/core";
import { Failure } from "./failure.ts";

/** How far back the first build of a store looks, so one that arrives later still finds its place. */
const FIRST_REACH = 200;

/** Git in one folder. Arguments never go through a shell. */
export class Git {
  readonly #root: string;

  constructor(root: string) {
    this.#root = root;
  }

  async run(args: readonly string[], input?: string): Promise<Buffer> {
    const child = spawn("git", args, { cwd: this.#root, stdio: ["pipe", "pipe", "pipe"] });
    const output: Buffer[] = [];
    const errors: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
    // Git can stop before it has read everything; its exit code says why.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
    const code = await new Promise<number | null>((done, failed) => {
      child.on("error", (error) => failed(new Failure(`git could not start: ${error.message}`)));
      child.on("close", done);
    });
    if (code !== 0) {
      throw new Failure(`git ${args[0]} failed: ${Buffer.concat(errors).toString().trim()}`);
    }
    return Buffer.concat(output);
  }

  async text(...args: string[]): Promise<string> {
    return (await this.run(args)).toString().trim();
  }

  async lines(...args: string[]): Promise<string[]> {
    const text = await this.text(...args);
    return text === "" ? [] : text.split("\n");
  }

  /** The full id of a commit. */
  async commit(name: string): Promise<string> {
    try {
      return await this.text(
        "rev-parse",
        "--verify",
        "--quiet",
        "--end-of-options",
        `${name}^{commit}`,
      );
    } catch {
      throw new Failure(
        `Git doesn't know "${name}". If it is a tag, get the tags first: git fetch --tags`,
      );
    }
  }

  async facts(commit: string): Promise<Build["commit"]> {
    const format = ["%cI", "%an", "%s"].join("%x00");
    const [date = "", author = "", message = ""] = (
      await this.text("show", "--no-patch", `--format=${format}`, commit)
    ).split("\0");
    return { sha: commit, date, ...(author && { author }), ...(message && { message }) };
  }

  /**
   * The first-parent commits before `commit`, newest first, back to one in `known`.
   */
  async ancestors(commit: string, known: ReadonlySet<string>): Promise<string[]> {
    const all = (await this.lines("rev-list", "--first-parent", commit)).slice(1);
    const nearest = all.findIndex((ancestor) => known.has(ancestor));
    if (nearest >= 0) return all.slice(0, nearest + 1);
    if (known.size > 0 && (await this.text("rev-parse", "--is-shallow-repository")) === "true") {
      throw new Failure(
        "This is a shallow clone, so the build's place in the history can't be found. " +
          "Fetch all of it: `git fetch --unshallow`, or `fetch-depth: 0` in actions/checkout.",
      );
    }
    return all.slice(0, FIRST_REACH);
  }

  /** The files that differ, as the project calls them. One outside of it keeps its place in the repo. */
  async changedFiles(from: string, to?: string): Promise<string[]> {
    const inside = await this.text("rev-parse", "--show-prefix");
    const range = to === undefined ? [from] : [from, to];
    const names = await this.run(["diff", "--name-only", "--no-renames", "-z", ...range]);
    // Without `to`, up to the files as they are now. Git leaves new ones out of a diff.
    const added =
      to === undefined
        ? await this.run(["ls-files", "--others", "--exclude-standard", "--full-name", "-z"])
        : "";
    return `${names}${added}`
      .split("\0")
      .filter((file) => file !== "")
      .map((file) => (file.startsWith(inside) ? file.slice(inside.length) : file));
  }

  /** Where this work left the branch it goes to: `since`, the one in the settings, or what looks like it. */
  async leftAt(since: string | undefined, named: string | undefined): Promise<string> {
    const branches =
      since === undefined
        ? named !== undefined
          ? [`origin/${named}`, named]
          : ["origin/HEAD", "origin/main", "main", "origin/master", "master"]
        : [await this.commit(since)];
    for (const branch of branches) {
      const left = await this.text("merge-base", "HEAD", branch).catch(() => "");
      if (left !== "") return left;
    }
    throw new Failure(
      `Git can't find where this work left ${named ?? "the main branch"}. ` +
        "Say it with --since <branch or commit>.",
    );
  }

  /** A copy of a commit in a new folder. */
  async checkOut(commit: string, folder: string): Promise<void> {
    const quiet = ["-c", "core.hooksPath=/dev/null", "worktree"];
    await this.run([...quiet, "add", "--detach", "--force", folder, commit]);
  }

  async removeCopy(folder: string): Promise<void> {
    await this.run(["worktree", "remove", "--force", folder]);
  }

  async contains(newer: string, older: string): Promise<boolean> {
    return (await this.text("merge-base", newer, older).catch(() => "")) === older;
  }

  /** The contents of blobs by their git id. */
  async blobs(ids: readonly string[]): Promise<Map<string, Buffer>> {
    const found = new Map<string, Buffer>();
    if (ids.length === 0) return found;
    const output = await this.run(["cat-file", "--batch"], `${ids.join("\n")}\n`);
    // Each is `<id> <type> <size>\n<content>\n`.
    let offset = 0;
    for (const id of ids) {
      const end = output.indexOf("\n", offset);
      const [, type, size] = output.toString("latin1", offset, end).split(" ");
      if (type !== "blob") throw new Failure(`git has no file with the id ${id}.`);
      const start = end + 1;
      found.set(id, output.subarray(start, start + Number(size)));
      offset = start + Number(size) + 1;
    }
    return found;
  }
}

/** The pull request a commit on the main line came from, as GitHub writes it in the message. */
export function pullOf(
  message: string | undefined,
  projectUrl: string | undefined,
): Pick<Build, "pull"> {
  const found = /\(#(\d+)\)$|^Merge pull request #(\d+) /.exec(message ?? "");
  const number = Number(found?.[1] ?? found?.[2] ?? 0);
  if (message === undefined || number === 0) return {};
  const title = message.replace(/\s*\(#\d+\)$/, "");
  const url = pullUrl(projectUrl, number);
  return { pull: { number, ...(title !== "" && { title }), ...(url && { url }) } };
}

/** Where a pull request is, for a project on GitHub. */
export const pullUrl = (projectUrl: string | undefined, number: number): string | undefined =>
  /^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(projectUrl ?? "")
    ? `${projectUrl}/pull/${number}`
    : undefined;
