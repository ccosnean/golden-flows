import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { type SampleFlow, signIn, welcome } from "./sample.ts";
import { here, run } from "./terminal.ts";

// These run the steps of the workflows, which start some twenty programs in one test. It takes a second or
// two, and much longer while everything else in the repo is tested. The limit is only for one that hangs.
vi.setConfig({ testTimeout: 20_000 });

interface Step {
  readonly name?: string;
  readonly uses?: string;
  readonly run?: string;
}
interface Workflow {
  readonly permissions: object;
  readonly env?: Record<string, string>;
  readonly on: Record<string, unknown>;
  readonly jobs: Record<
    string,
    { readonly steps?: Step[]; readonly env?: object; readonly permissions?: object }
  >;
}

const read = (path: string): string => readFileSync(join(here.project.root, path), "utf8");
const workflow = (name: string): Workflow => parse(read(`.github/workflows/${name}.yml`));

/** A new project: the sample has its settings already. */
const fresh = (): void => rmSync(join(here.project.root, "goldenflows.json"));
const tool = ["--tool", "someone/goldenflows"];

describe("init", () => {
  it("sets up a Flutter project, and leaves alone what is there", async () => {
    fresh();
    here.project.write("pubspec.yaml", "name: shop");
    here.project.write(".gitignore", "build/");
    const { code, out } = await run("init");
    expect(code).toBe(0);
    expect(JSON.parse(read("goldenflows.json"))).toMatchObject({
      record: "flutter test --tags flow",
      screens: ["lib/*"],
    });
    expect(read(".gitignore")).toBe("build/\n.goldenflows/\n");
    expect(out).toContain("run this again with --tool");
    here.project.write("goldenflows.json", '{ "project": "mine", "title": "Mine" }');
    expect((await run("init")).out).toContain("goldenflows.json is there already");
    expect(read("goldenflows.json")).toContain("mine");
    expect(read(".gitignore").match(/\.goldenflows\//g)).toHaveLength(1);
  });

  it("goes on with a project from before 0.3, and gives its settings the new name", async () => {
    fresh();
    here.project.write("golden-flows.json", '{ "project": "old", "title": "Old" }');
    here.project.write(".golden-flows-store/refs/main.json", "{");
    // Its builds are found where they were: this one is damaged.
    expect((await run("reindex")).error).toContain("refs/main.json");
    expect((await run("init")).out).toContain("golden-flows.json is called goldenflows.json now");
    expect(read("goldenflows.json")).toContain("old");
    expect((await run("reindex")).error).toContain("refs/main.json");
  });

  it("writes workflows for the version it is, and replaces changed ones only when asked", async () => {
    here.project.write("pubspec.yaml", "name: shop");
    here.project.write(".fvmrc", '{"flutter":"3.0.0"}');
    await run("init", ...tool);
    const judge = ".github/workflows/flows-judge.yml";
    expect(read(judge)).toMatch(
      /uses: someone\/goldenflows\/integrations\/github\/setup@v\d+\.\d+\.\d+\n/,
    );
    const recording = read(".github/workflows/flows-recording.yml");
    expect(recording).toContain("jq -r .flutter .fvmrc");
    for (const file of readdirSync(join(here.project.root, ".github/workflows"))) {
      expect(read(`.github/workflows/${file}`)).not.toContain("__");
    }
    here.project.write(judge, "name: mine");
    const again = await run("init", ...tool);
    expect(again.out).toContain("flows-judge.yml is there and different");
    expect(again.out).toContain("flows-main.yml is up to date");
    expect(read(judge)).toBe("name: mine");
    await run("init", "--tool", "someone/goldenflows@main", "--force");
    expect(read(judge)).toContain("setup@main\n");
  });

  it("knows a project in a folder of its repository", async () => {
    here.project.write("apps/shop/index.js", "");
    here.project.commit("Start");
    here.project.git("branch", "--move", "master");
    const folder = join(here.project.root, "apps/shop");
    await run("init", ...tool, "--project", folder);
    expect(read("apps/shop/goldenflows.json")).toContain('"title": "Shop"');
    expect(read(".github/workflows/flows-main.yml")).toContain("working-directory: apps/shop");
    expect(read(".github/workflows/flows-main.yml")).toContain("branches: [master]");
    expect(read(".github/workflows/flows-recording.yml")).toContain("# Install here what");
  });

  it("says what it can't do", async () => {
    expect((await run("init", "--tool", "goldenflows")).error).toContain("<owner>/<repo>");
    rmSync(join(here.project.root, ".git"), { recursive: true });
    expect((await run("init")).error).toContain("git init");
  });
});

describe("the workflows", () => {
  it("give rights only to what never runs code of a pull request", async () => {
    await run("init", ...tool);
    const names = readdirSync(join(here.project.root, ".github/workflows"));
    expect(names).toHaveLength(6);
    for (const name of names) {
      const { permissions, jobs, on } = workflow(name.replace(".yml", ""));
      expect(permissions).toEqual({ contents: "read" });
      const text = read(`.github/workflows/${name}`);
      // Only the steps that publish get a key, and none of these runs code of a pull request.
      const keys = new Set(text.match(/secrets\.\w+/g));
      const publishes = ["main", "release", "stable", "judge"].some(
        (one) => name === `flows-${one}.yml`,
      );
      // The same key, also under the name it had before 0.3.
      const key = ["secrets.GOLDENFLOWS_API_KEY", "secrets.GOLDEN_FLOWS_API_KEY"];
      expect([...keys]).toEqual(publishes ? key : []);
      expect(text).not.toContain("secrets: inherit");
      for (const { env = {}, steps = [] } of Object.values(jobs)) {
        expect(JSON.stringify(env)).not.toContain("secrets.");
        for (const step of steps) {
          if (JSON.stringify(step).includes("secrets.")) expect(step.run).toContain("goldenflows ");
        }
      }
      if ("pull_request" in on || "workflow_call" in on) {
        for (const job of Object.values(jobs)) expect(job.permissions).toBeUndefined();
      }
      for (const { steps = [] } of Object.values(jobs)) {
        // Text of others must never become part of a script.
        for (const step of steps) expect(step.run ?? "").not.toContain("${{");
        for (const { uses } of steps) {
          if (uses?.startsWith("someone/")) continue;
          if (uses !== undefined) expect(uses).toMatch(/@[0-9a-f]{40}$/);
        }
      }
    }
    expect(read(".github/workflows/flows-judge.yml")).not.toMatch(/ref: .*(head|COMMIT)/);
  });
});

/** Runs the scripts of a job the way GitHub does, with a stand-in for GitHub. */
describe("the steps of a workflow", () => {
  let command: string;
  // One file starts several times faster, and these steps start it often.
  beforeAll(async () => {
    command = mkdtempSync(join(tmpdir(), "goldenflows-command-"));
    const main = fileURLToPath(new URL("../src/main.ts", import.meta.url));
    writeFileSync(
      join(command, "start.ts"),
      `import { main } from ${JSON.stringify(main)};\nprocess.exitCode = await main(process.argv.slice(2), () => Promise.reject());\n`,
    );
    await build({
      input: join(command, "start.ts"),
      platform: "node",
      output: { file: join(command, "goldenflows.mjs"), format: "esm", codeSplitting: false },
      logLevel: "warn",
    });
  });
  afterAll(() => rmSync(command, { recursive: true, force: true }));

  let temp: string;
  beforeEach(async () => {
    temp = mkdtempSync(join(tmpdir(), "goldenflows-runner-"));
    mkdirSync(join(temp, "bin"));
    const script = (name: string, text: string): void => {
      writeFileSync(join(temp, "bin", name), `#!/usr/bin/env bash\n${text}\n`);
      chmodSync(join(temp, "bin", name), 0o755);
    };
    script("goldenflows", `exec "${process.execPath}" "${command}/goldenflows.mjs" "$@"`);
    cpSync(fileURLToPath(new URL("fake_gh.mjs", import.meta.url)), join(temp, "bin/gh"));
    await run("init", ...tool);
  });
  afterEach(() => rmSync(temp, { recursive: true, force: true }));

  const save = (state: object): void =>
    writeFileSync(join(temp, "github.json"), JSON.stringify(state));
  const saved = () => JSON.parse(readFileSync(join(temp, "github.json"), "utf8"));
  const summary = (): string => readFileSync(join(temp, "summary.md"), "utf8");

  /** Puts a recording where the download step leaves it. */
  function download(flows: readonly SampleFlow[], name = "recording"): void {
    here.project.record(flows, ".recorded");
    rmSync(join(temp, name), { recursive: true, force: true });
    cpSync(join(here.project.root, ".recorded"), join(temp, name), { recursive: true });
    rmSync(join(here.project.root, ".recorded"), { recursive: true });
  }

  function runJob(name: string, job: string, env: Record<string, string>): string {
    let output = "";
    const { jobs, env: shared = {} } = workflow(name);
    const { steps = [] } = jobs[job] ?? {};
    for (const step of steps) {
      if (step.run === undefined || step.name?.startsWith("Get the commits")) continue;
      const { status, stdout, stderr } = spawnSync(
        "bash",
        ["--noprofile", "--norc", "-eo", "pipefail", "-c", step.run],
        {
          cwd: here.project.root,
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: `${temp}/bin:${process.env["PATH"]}`,
            FAKE_GH: join(temp, "github.json"),
            GH_REPO: "someone/shop",
            RUNNER_TEMP: temp,
            GITHUB_STEP_SUMMARY: join(temp, "summary.md"),
            GITHUB_OUTPUT: join(temp, "output"),
            ...shared,
            RUN_URL: "https://example.com/run",
            JUDGE_URL: "https://example.com/judge",
            GOLDENFLOWS_STORE: join(here.project.root, ".goldenflows/store"),
            ...env,
          },
        },
      );
      output += stdout + stderr;
      if (status !== 0) return `${step.name} failed: ${output}`;
    }
    return output;
  }

  /** The main branch at its first version, and work that left it. */
  function start(): string {
    const first = here.project.commit("Open the shop (#1)");
    download([signIn("blue"), welcome]);
    expect(
      runJob("flows-main", "publish", { GITHUB_SHA: first, COMPLETE: "--complete" }),
    ).toContain("This is the first version.");
    rmSync(join(temp, "recording"), { recursive: true });
    here.project.git("checkout", "--quiet", "-b", "work");
    const commit = here.project.commit("Make it green");
    here.project.git("checkout", "--quiet", "main");
    save({ head: commit, title: "--Green, $(whoami)", url: "https://example.com/7", body: "Why." });
    return commit;
  }
  const judging = (commit: string, more: object = {}) => ({
    NUMBER: "7",
    COMMIT: commit,
    RUN_URL: "https://example.com/run",
    COMPLETE: "--complete",
    JUDGED: "success",
    ...more,
  });

  it("judge a pull request, and close it", () => {
    const commit = start();
    download([signIn("green"), welcome]);
    expect(runJob("flows-judge", "judge", judging(commit))).toContain("Built pull request 7.");
    const { body } = saved();
    expect(body).toMatch(/^Why\.\n\n<!-- golden-flows:start -->/);
    expect(body).toContain("Changed, not declared (1)");
    expect(summary()).toContain("Changed, not declared (1)");
    expect(runJob("flows-judge", "close", { NUMBER: "7" })).toContain("Closed pull request 7");
  });

  it("judge again when its author says more, and write only what is new", () => {
    const commit = start();
    download([signIn("green"), welcome]);
    runJob("flows-judge", "judge", judging(commit));
    const { body } = saved();
    save({ ...saved(), body: `${body}\n\n\`\`\`flows\naccount/*: Green is calmer\n\`\`\`` });
    const again = runJob("flows-judge", "describe", { NUMBER: "7" });
    expect(again).toContain("1 flow changed as expected");
    expect(saved().body).toContain("Changed as expected (1)");
    expect(saved().body).toContain("Green is calmer\n```");
    // Nothing is written when nothing is different, or it would never end.
    const log = () => readFileSync(join(temp, "github.json.log"), "utf8").match(/PATCH/g)?.length;
    const before = log();
    runJob("flows-judge", "describe", { NUMBER: "7" });
    expect(log()).toBe(before);
  });

  it("say when nothing was recorded, when flows failed, and leave newer work alone", () => {
    const commit = start();
    runJob("flows-judge", "judge", judging(commit, { COMPLETE: "" }));
    expect(saved().body).toContain("nothing could be recorded");
    expect(saved().body).toContain("https://example.com/run");

    expect(saved().checks.at(-1)).toMatch(/^failure: Nothing could be recorded, .*\/run$/);

    // The welcome flow failed, so the recording doesn't have it.
    download([signIn("blue")]);
    runJob("flows-judge", "judge", judging(commit, { COMPLETE: "" }));
    expect(saved().body).toContain("Checked less than before (1)");

    save({ ...saved(), head: "something newer", body: "Untouched" });
    expect(runJob("flows-judge", "judge", judging(commit))).toContain("Something newer was pushed");
    expect(saved().body).toBe("Untouched");
    save({ ...saved(), head: commit, state: "closed" });
    expect(runJob("flows-judge", "judge", judging(commit))).toContain("isn't open anymore");
    expect(saved().body).toBe("Untouched");
  });

  it("show in a check what is going on", () => {
    const commit = start();
    runJob("flows-judge", "started", { COMMIT: commit });
    download([signIn("green"), welcome]);
    runJob("flows-judge", "judge", judging(commit, { SAID: "1 flow changed" }));
    runJob("flows-judge", "describe", { NUMBER: "7", COMMIT: commit });
    expect(saved().checks).toEqual([
      "pending: Recording the flows, https://example.com/run",
      "pending: Comparing with the main branch, https://example.com/judge",
      "success: 1 flow changed, https://example.com/judge",
      "success: 1 flow changed, https://example.com/judge",
    ]);
    expect(readFileSync(join(temp, "output"), "utf8")).toContain("said=1 flow changed\n");
  });

  it("say in a merged pull request where it is, in one note", () => {
    start();
    const report = "<!-- golden-flows:start -->\n\nReport\n\n<!-- golden-flows:end -->";
    save({ ...saved(), body: `Why, "$HOME" \\1.\n\n${report}`, merged: 7 });
    const sha = { GITHUB_SHA: "abcdef1234" };
    runJob("flows-main", "merged", sha);
    expect(readFileSync(join(temp, "output"), "utf8")).toContain("pull=7\n");
    expect(saved().body).toMatch(/^Why, "\$HOME" \\1\.\n\n<!-- [\s\S]*⏳ \*\*Merged[\s\S]*Report/);
    const ended = (more: object): string => {
      const good = { RECORDED: "success", PUBLISHED: "yes", AS_SHOWN: "success", SITE: "" };
      runJob("flows-main", "tell", { NUMBER: "7", ...sha, ...good, ...more });
      const { body } = saved();
      expect(body.match(/golden-flows:merged -->/g)).toHaveLength(1);
      expect(body.endsWith(report)).toBe(true);
      return body;
    };
    expect(ended({ SITE: "https://example.com/shop/" })).toContain(
      "✅ **On the main line** as of `abcdef1`. [Look at it](https://example.com/shop/)",
    );
    expect(ended({ AS_SHOWN: "failure" })).toContain("what no pull request had shown");
    expect(ended({ RECORDED: "failure" })).toContain("some flows failed");
    expect(ended({ PUBLISHED: "", AS_SHOWN: "failure" })).toContain("the site doesn't show it");
    // A description can be empty, and a push can come without a pull request.
    save({ ...saved(), body: "", merged: undefined });
    expect(runJob("flows-main", "merged", sha)).toContain("No pull request was merged");
    save({ ...saved(), merged: 7 });
    runJob("flows-main", "merged", sha);
    expect(saved().body).toContain("⏳ **Merged");
  });

  it("raise an alarm when main becomes what nobody showed", () => {
    start();
    const second = here.project.commit("A quick fix");
    download([signIn("red"), welcome]);
    const out = runJob("flows-main", "publish", { GITHUB_SHA: second, COMPLETE: "--complete" });
    expect(out).toMatch(/^Did it become what the pull requests showed\? failed/);
    expect(summary()).toContain("in a way that no pull request showed");
  });

  it("mark a release, and remember what is unstable", () => {
    start();
    here.project.git("tag", "v1.0.0");
    expect(runJob("flows-release", "release", { TAG: "v1.0.0" })).toContain("v1.0.0 shipped");
    download([signIn("red"), welcome], "recordings/one");
    download([signIn("blue"), welcome], "recordings/two");
    expect(runJob("flows-stable", "compare", {})).toContain("1 flow came out differently");
    const store = join(here.project.root, ".goldenflows/store/refs/unstable.json");
    expect(readFileSync(store, "utf8")).toContain("account/sign_in");
  });

  it("have no mistakes that a linter knows", () => {
    const lint = spawnSync("actionlint", [], { cwd: here.project.root, encoding: "utf8" });
    // Only where it is installed. CI has it.
    if (lint.error !== undefined && process.env["CI"] === undefined) return;
    expect(lint.stdout).toBe("");
  });
});

it("tells agents how to work with it, with a command that exists", async () => {
  const { code, out } = await run("instructions");
  expect(code).toBe(0);
  expect(out).toContain("goldenflows check --scope");
  const [, help = ""] = /```bash\n([\s\S]*?)```/.exec(out) ?? [];
  const known = (await run("--help")).out;
  for (const option of help.match(/--[a-z]+/g) ?? []) expect(known).toContain(option);
});

it("the setup action finds everything it names", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url));
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  }).split("\n");
  for (const file of ["install.sh", "action.yml"]) {
    expect(files).toContain(`integrations/github/setup/${file}`);
  }
  expect(files).toContain(".nvmrc");
});
