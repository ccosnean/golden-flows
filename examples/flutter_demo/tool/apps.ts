// Makes other versions of the demo app from the one in this folder, records them, and keeps them in a
// git repo of their own, the way a project and its CI would.
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { cpus, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import manifest from "../package.json" with { type: "json" };
import { flutterRun, goldenFlows, record, run } from "./run.ts";
import { type Change, changes } from "./versions.ts";

const demo = fileURLToPath(new URL("..", import.meta.url));
const root = fileURLToPath(new URL("../../..", import.meta.url));

/** What an app is made of. */
const files = [
  "lib",
  "test",
  "fonts",
  "pubspec.yaml",
  "pubspec.lock",
  "analysis_options.yaml",
  "dart_test.yaml",
];

/** Recordings at the same time. Each one runs a compiler and several test processes. */
const AT_ONCE = Math.max(1, Math.min(3, Math.floor(cpus().length / 4)));

/** What someone does to the app, told forwards. */
export interface Work {
  readonly edits?: readonly {
    readonly file: string;
    /** It has to be in the file exactly once. */
    readonly find: string;
    readonly with: string;
  }[];
  readonly added?: Readonly<Record<string, string>>;
  readonly removed?: readonly string[];
}

/** An app in a folder that can be recorded. */
export interface App {
  readonly folder: string;
}

export interface Recorded {
  readonly folder: string;
  /** Whether every flow ran to its end. */
  readonly complete: boolean;
}

/** A temporary folder with apps in it. Call `close` when done. */
export class Workshop {
  readonly #folder: string;
  /** Folders to record in. Each is used again, so Flutter compiles only what differs. */
  readonly #benches: string[] = [];
  #made = 0;

  private constructor(folder: string) {
    this.#folder = folder;
  }

  static async open(): Promise<Workshop> {
    return new Workshop(await mkdtemp(join(tmpdir(), "goldenflows-demo-")));
  }

  close(): Promise<void> {
    return rm(this.#folder, { recursive: true, force: true });
  }

  place(name: string): string {
    return join(this.#folder, name);
  }

  /** The app after change `version`: the one in this folder without every later change. */
  async appAt(version = changes.length - 1): Promise<App> {
    const folder = this.place(`app-${++this.#made}`);
    await mkdir(folder);
    for (const name of files) await cp(join(demo, name), join(folder, name), { recursive: true });
    for (const later of changes.slice(version + 1).reverse()) {
      await change(folder, undo(later), `"${later.message}"`);
    }
    return { folder };
  }

  /** The app after someone worked on it. */
  async appWith(work: Work, name: string, version?: number): Promise<App> {
    const app = await this.appAt(version);
    await change(app.folder, work, name);
    return app;
  }

  async record({ folder }: App): Promise<Recorded> {
    const known = this.#benches.pop();
    const bench = known ?? (await this.#newBench());
    for (const name of files) await sync(join(folder, name), join(bench, name));
    const options = { cwd: bench, quiet: true };
    if (known === undefined) {
      await flutterRun(["pub", "get", "--offline", "--enforce-lockfile"], options);
    }
    const out = `${folder}-recording`;
    const failure = await record(out, options).then(
      () => undefined,
      (error: unknown) => error,
    );
    this.#benches.push(bench);
    // A flow that fails is left out, and the others are there. Nothing at all is a broken app.
    if (
      failure !== undefined &&
      !(await readdir(out).catch((): string[] => [])).includes("bundle.json")
    ) {
      throw failure;
    }
    return { folder: out, complete: failure === undefined };
  }

  async #newBench(): Promise<string> {
    // As deep as the demo is, because it finds the SDK by a path.
    const top = await mkdtemp(this.place("bench-"));
    const bench = join(top, "examples/flutter_demo");
    await mkdir(bench, { recursive: true });
    await cp(join(root, ".fvmrc"), join(top, ".fvmrc"));
    await symlink(join(root, "sdks"), join(top, "sdks"));
    return bench;
  }
}

/** Makes `to` hold what `from` does. A file that is the same already isn't touched. */
async function sync(from: string, to: string): Promise<void> {
  if ((await stat(from)).isFile()) {
    const [wanted, now] = await Promise.all([readFile(from), readFile(to).catch(() => undefined)]);
    if (now === undefined || !wanted.equals(now)) await writeFile(to, wanted);
    return;
  }
  await mkdir(to, { recursive: true });
  const names = await readdir(from);
  for (const name of await readdir(to)) {
    if (!names.includes(name)) await rm(join(to, name), { recursive: true });
  }
  for (const name of names) await sync(join(from, name), join(to, name));
}

const undo = ({ edits = [], added = [], removed = {} }: Change): Work => ({
  edits: edits.map(({ file, now, before }) => ({ file, find: now, with: before })),
  removed: added,
  added: removed,
});

async function change(folder: string, work: Work, name: string): Promise<void> {
  for (const { file, find, with: text } of work.edits ?? []) {
    const before = await readFile(join(folder, file), "utf8");
    if (before.split(find).length !== 2) {
      throw new Error(
        `${name}: ${file} doesn't have this exactly once anymore, so this app can't be made. ` +
          `Update the edit in tool/:\n${find}`,
      );
    }
    await writeFile(
      join(folder, file),
      before.replace(find, () => text),
    );
  }
  for (const [file, text] of Object.entries(work.added ?? {})) {
    await mkdir(dirname(join(folder, file)), { recursive: true });
    await writeFile(join(folder, file), text);
  }
  for (const file of work.removed ?? []) await rm(join(folder, file));
}

/** Does all of the jobs, as many at the same time as the computer can take. */
export async function sideBySide(jobs: readonly (() => Promise<void>)[]): Promise<void> {
  const waiting = jobs.values();
  const worker = async (): Promise<void> => {
    for (const job of waiting) await job();
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

export interface Commit {
  readonly message: string;
  readonly author: string;
  readonly date: string;
}

export interface PublicRepo {
  readonly url: string;
  readonly site: string;
  /** Files that only the repo has, such as its README. */
  readonly extra: string;
}

/** A git repo with the app in it, and its builds in `store`: a folder, seen from the repo. */
export class Repo {
  readonly folder: string;
  /** Set when others get the repo: then nothing in it is about this computer or this folder. */
  readonly #shared: (PublicRepo & { readonly store: string }) | undefined;

  private constructor(folder: string, shared?: PublicRepo & { readonly store: string }) {
    this.folder = folder;
    this.#shared = shared;
  }

  static async create(folder: string, store: string, shared?: PublicRepo): Promise<Repo> {
    const repo = new Repo(folder, shared && { ...shared, store });
    await mkdir(folder, { recursive: true });
    await repo.git(["init", "--quiet", "--initial-branch=main"]);
    const config = JSON.parse(await readFile(join(demo, "goldenflows.json"), "utf8")) as object;
    const own = shared && {
      $schema: undefined,
      record: "flutter test --tags flow",
      setup: "flutter pub get",
      url: shared.url,
      site: shared.site,
    };
    await writeFile(
      join(folder, "goldenflows.json"),
      `${JSON.stringify({ ...config, ...(own ?? { store }) }, null, 2)}\n`,
    );
    return repo;
  }

  /** The same repo in another place. A store next to it has to be copied with it. */
  static at(folder: string): Repo {
    return new Repo(folder);
  }

  git(args: readonly string[], by?: Commit): Promise<string> {
    // Nothing from the git settings of whoever runs this.
    const own = ["commit.gpgSign=false", "tag.gpgSign=false", "core.hooksPath=/dev/null"];
    const settings = own.flatMap((setting) => ["-c", setting]);
    const person = by && { NAME: by.author, EMAIL: "demo@example.com", DATE: by.date };
    const env = Object.fromEntries(
      Object.entries(person ?? {}).flatMap(([key, value]) => [
        [`GIT_AUTHOR_${key}`, value],
        [`GIT_COMMITTER_${key}`, value],
      ]),
    );
    return run("git", [...settings, ...args], { cwd: this.folder, quiet: true, env });
  }

  /** Commits an app as it is, with everything it no longer has gone. */
  async commit(app: App, commit: Commit): Promise<void> {
    for (const name of await readdir(this.folder)) {
      if (name !== ".git" && name !== "goldenflows.json") {
        await rm(join(this.folder, name), { recursive: true });
      }
    }
    for (const name of [...files, ".github"]) {
      const from = join(app.folder, name);
      await cp(from, join(this.folder, name), { recursive: true }).catch((error: unknown) => {
        // Only some apps have workflows.
        if (name !== ".github") throw error;
      });
    }
    if (this.#shared !== undefined) await this.#share(this.#shared);
    await this.git(["add", "--all"]);
    await this.git(["commit", "--quiet", "--allow-empty", "--message", commit.message], commit);
  }

  /** Takes the SDK from pub.dev, because its folder isn't there. */
  async #share({ extra }: PublicRepo): Promise<void> {
    await cp(extra, this.folder, { recursive: true });
    await rm(join(this.folder, "pubspec.lock"));
    const pubspec = join(this.folder, "pubspec.yaml");
    const before = await readFile(pubspec, "utf8");
    const after = before.replace(
      "  goldenflows:\n    path: ../../sdks/flutter\n",
      `  goldenflows: ^${manifest.version}\n`,
    );
    if (after === before) throw new Error("pubspec.yaml doesn't take the SDK from its folder.");
    await writeFile(pubspec, after);
  }

  cli(args: readonly string[]): Promise<string> {
    const store = this.#shared?.store;
    return goldenFlows(args, {
      cwd: this.folder,
      quiet: true,
      ...(store !== undefined && { env: { GOLDENFLOWS_STORE: store } }),
    });
  }

  /** Builds work on a branch as a pull request, and goes back to main. */
  async pullRequest(
    app: App,
    recordings: readonly string[],
    about: {
      readonly number: number;
      readonly title: string;
      readonly author: string;
      readonly date: string;
      readonly says?: string;
      readonly complete?: boolean;
      readonly shards?: number;
    },
  ): Promise<void> {
    const { number, title, says, complete = true, shards } = about;
    await this.git(["checkout", "--quiet", "-b", `work-${number}`]);
    await this.commit(app, { ...about, message: title });
    // Next to the repo, so it isn't one of the files that changed.
    const description = `${this.folder}-${number}.md`;
    await writeFile(description, says ?? "");
    await this.cli([
      "build",
      ...recordings,
      ...(complete ? ["--complete"] : []),
      ...(shards === undefined ? [] : ["--shards", `${shards}`]),
      ...["--pull", `${number}`, "--title", title],
      ...["--url", `${this.#shared?.url ?? "https://example.com/corner-shop"}/pull/${number}`],
      ...["--description", description],
    ]);
    await this.git(["checkout", "--quiet", "main"]);
  }
}
