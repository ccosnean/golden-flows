import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import {
  flowId,
  isTold,
  nextScope,
  paths,
  type ReadScope,
  readUnstable,
  type StoredBuild,
} from "@goldenflows/core";
import {
  buildRecording,
  judgeBuilds,
  MemoryStore,
  putBuild,
  type Recording,
  readDocument,
} from "@goldenflows/store";
import { setting } from "../env.ts";
import { exit, Failure } from "../failure.ts";
import { Git } from "../git.ts";
import { configFile, identity, type Project } from "../project.ts";
import { count } from "../publish.ts";
import { type Recorded, recordCommand, recordFlows, runInShell } from "../record.ts";
import { reportLines } from "../report_text.ts";
import { writeSheets } from "../sheet.ts";
import { validRecording } from "./validate.ts";

export interface CheckOptions {
  /** A branch or commit to compare with, instead of where this work left the main branch. */
  readonly since?: string;
  /** Only these flows, as patterns. */
  readonly only: readonly string[];
  /** What was said to change. */
  readonly scope: ReadScope | undefined;
  readonly json: boolean;
  /** A folder for a picture of each difference. */
  readonly sheet?: string;
  /** The variants to draw there, instead of the default one and the narrowest. */
  readonly variants?: readonly string[];
  readonly progress: (message: string) => void;
}

/** What a command prints, and how it went. */
export interface Outcome {
  readonly text: string;
  readonly code: number;
}

/**
 * What the work in this folder changes, committed or not. Both sides are recorded on this computer, so
 * its fonts and its Flutter make no difference.
 */
export async function check(project: Project, options: CheckOptions): Promise<Outcome> {
  const { only, progress, sheet, variants: draw = [] } = options;
  const command = recordCommand(project);
  const git = new Git(project.root);
  const base = await git.leftAt(options.since, project.config.branches?.[0]);
  const work = await mkdtemp(join(tmpdir(), "goldenflows-check-"));
  try {
    progress("Recording the flows as they are now…");
    const now = await recordFlows(command, { cwd: project.root, out: join(work, "now"), only });
    if (now.recording === undefined) {
      throw new Failure(`No flow was recorded. This is how \`${command}\` ended:\n${now.output}`);
    }
    const known = Object.keys(now.recording.bundle.variants);
    const unknown = draw.find((variant) => !known.includes(variant));
    if (unknown !== undefined) {
      throw new Failure(
        `No variant is called "${unknown}". There are: ${known.join(", ")}.`,
        exit.usage,
      );
    }
    const before = await recordingAt(project, git, base, now.recording, { ...options, work });

    const store = new MemoryStore();
    const head = await git.commit("HEAD");
    const build = async (recording: Recording, sha: string, complete: boolean) =>
      buildRecording(store, recording, {
        project: project.config.project,
        created: new Date().toISOString(),
        commit: await git.facts(sha),
        ancestors: [],
        complete,
      });
    const [older, newer]: [StoredBuild, StoredBuild] = [
      await putBuild(store, await build(before, base, true)),
      await putBuild(store, await build(now.recording, head, now.complete), { preview: true }),
    ];
    const unstable = await readDocument(project.store, paths.unstable, readUnstable);
    const { report } = await judgeBuilds(store, {
      project: identity(project),
      before: older,
      after: newer,
      scope: nextScope(undefined, options.scope),
      files: (await git.changedFiles(base)).filter((file) => isTold(file, project.config)),
      settings: project.config,
      unstable: unstable?.flows ?? [],
    });
    const sheets =
      sheet === undefined
        ? []
        : await writeSheets(store, sheet, report, older.build, newer.build, draw);

    const code =
      now.complete && (report.verdict === "expected" || report.verdict === "unchanged")
        ? exit.ok
        : exit.failed;
    if (options.json) return { text: JSON.stringify(report, null, 2), code };
    const ids = new Set(now.recording.flows.map(({ flow }) => flowId(flow))).size;
    const variants = newer.build.coverage.length;
    const compared =
      `Compared with ${base.slice(0, 7)}: ${count(ids, "flow")}` +
      `${variants > 1 ? `, each in up to ${variants} variants` : ""}.`;
    return {
      code,
      text: [
        reportLines(report),
        ...(report.verdict === "undeclared"
          ? ['Say what is meant to change: --scope "<feature>/<flow>: why", or --scope none.']
          : []),
        ...(sheets.length > 0
          ? [`Look at them:\n${sheets.map((file) => `  ${file}`).join("\n")}`]
          : sheet !== undefined
            ? ["No pictures: nothing looks different."]
            : []),
        ...(now.complete ? [] : [`Not every flow ran to its end:\n${now.output}`]),
        compared,
      ].join("\n\n"),
    };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** The flows as they were at a commit. They are kept, because that never changes. */
async function recordingAt(
  project: Project,
  git: Git,
  commit: string,
  like: Recording,
  { only, progress, work }: CheckOptions & { readonly work: string },
): Promise<Recording> {
  const command = recordCommand(project);
  const { setup } = project.config;
  // Another Flutter, or another computer, draws other pictures.
  const key = [command, setup, only, like.bundle.renderer, like.bundle.variants];
  const hash = createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 16);
  const cache = join(cacheFolder(), project.config.project);
  const kept = join(cache, `${commit}-${hash}`);
  const known = await stat(kept).catch(() => undefined);
  if (known !== undefined) return validRecording(kept);

  progress(`Recording them as they were at ${commit.slice(0, 7)}…`);
  const copy = join(work, "copy");
  await git.checkOut(commit, copy);
  try {
    const cwd = join(copy, await git.text("rev-parse", "--show-prefix"));
    // The project didn't record anything yet.
    if (configFile(cwd) === undefined) {
      return { ...like, flows: [] };
    }
    if (setup !== undefined) {
      const { code, output } = await runInShell(setup, cwd);
      if (code !== 0) {
        throw new Failure(`\`${setup}\` failed at ${commit.slice(0, 7)}:\n${output}`);
      }
    }
    const out = join(work, "before");
    const made: Recorded = await recordFlows(command, { cwd, out, only });
    if (made.recording === undefined) {
      // Tests without a flow among them, as before the first one was written or when only a new one is
      // asked for.
      if (made.complete || only.length > 0) return { ...like, flows: [] };
      throw new Failure(
        `No flow was recorded at ${commit.slice(0, 7)}. This is how \`${command}\` ended:\n${made.output}`,
      );
    }
    if (made.complete && only.length === 0) await keep(out, kept, cache);
    else if (!made.complete) {
      progress("Some flows failed before this work too. They are compared with nothing.");
    }
    return made.recording;
  } finally {
    await git.removeCopy(copy).catch(() => undefined);
  }
}

const cacheFolder = (): string =>
  setting("CACHE") ??
  join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "goldenflows");

/** How many recordings of older commits stay on this computer. */
const KEPT = 5;

async function keep(recording: string, kept: string, cache: string): Promise<void> {
  await mkdir(cache, { recursive: true });
  // Another disk may hold it, where a rename can't go. Under another name first, as it takes a while.
  const draft = `${kept}.${process.pid}.tmp`;
  await cp(recording, draft, { recursive: true });
  await rename(draft, kept).catch(() => rm(draft, { recursive: true, force: true }));
  const all = await Promise.all(
    (await readdir(cache)).map(async (name) => ({
      name,
      time: (await stat(join(cache, name))).mtimeMs,
    })),
  );
  for (const { name } of all.sort((a, b) => b.time - a.time).slice(KEPT)) {
    await rm(join(cache, name), { recursive: true, force: true });
  }
}
