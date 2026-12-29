import { access, appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { readConfig } from "@goldenflows/core";
import { exit, Failure } from "../failure.ts";
import { workflows } from "../generated/integrations.ts";
import { Git } from "../git.ts";
import { CONFIG_FILE, OLD_CONFIG_FILE } from "../project.ts";
import { version } from "../version.ts";

const SETUP = "integrations/github/setup";
const ignored = [".goldenflows/"];

export interface InitOptions {
  /** The repo of this tool on GitHub, with a version when it isn't this one: `owner/repo@v1.0.0`. */
  readonly tool?: string;
  /** Workflows that are there already are written again. */
  readonly force: boolean;
}

/** Sets up a project: its goldenflows.json, what git leaves out, and the workflows. */
export async function init(folder: string, { tool, force }: InitOptions): Promise<string> {
  const root = resolve(folder);
  const git = new Git(root);
  const place = await placeOf(git);
  const isFlutter = await exists(join(root, "pubspec.yaml"));
  const said = [
    await writeConfig(root, isFlutter),
    await ignore(root),
    ...(tool === undefined
      ? []
      : await writeWorkflows(git, root, place, { uses: usesOf(tool), isFlutter, force })),
  ];
  const next = [
    isFlutter
      ? "Add the SDK and write the first flow, as in its guide."
      : `Say in ${CONFIG_FILE} how flows are recorded: "record".`,
    "Tell your agents, in AGENTS.md or CLAUDE.md: Before you change the app, run " +
      "`goldenflows instructions` and follow them.",
    tool === undefined
      ? "For pull requests on GitHub, run this again with --tool <owner>/<repo of this tool>."
      : `Add the address of the project on your site to ${CONFIG_FILE}: ` +
        '"site": "https://<site>/<project>/". Generate a key in its settings there, and keep it as the ' +
        "secret GOLDENFLOWS_API_KEY of the repository. Then start flows-main once by hand.",
  ];
  return [...said, "", "Next:", ...next.map((line) => `  - ${line}`)].join("\n");
}

/** Where the project is in its repository. */
async function placeOf(git: Git): Promise<string> {
  const prefix = await git.text("rev-parse", "--show-prefix").catch(() => {
    throw new Failure("This is not in a git repository. Create one first: git init", exit.usage);
  });
  if (/[^A-Za-z0-9_./-]/.test(prefix)) {
    throw new Failure(`The folder "${prefix}" has a character that workflows can't have.`);
  }
  return prefix === "" ? "." : prefix.replace(/\/$/, "");
}

function usesOf(tool: string): string {
  const [, repo, ref = `v${version}`] =
    /^([A-Za-z0-9-]+\/[A-Za-z0-9._-]+)(?:@([A-Za-z0-9._/-]+))?$/.exec(tool) ?? [];
  if (repo === undefined) {
    throw new Failure(`--tool needs <owner>/<repo>, not "${tool}".`, exit.usage);
  }
  return `${repo}/${SETUP}@${ref}`;
}

async function writeConfig(root: string, isFlutter: boolean): Promise<string> {
  const file = join(root, CONFIG_FILE);
  if (await exists(file)) return `${CONFIG_FILE} is there already.`;
  const old = join(root, OLD_CONFIG_FILE);
  if (await exists(old)) {
    await rename(old, file);
    return `${OLD_CONFIG_FILE} is called ${CONFIG_FILE} now. Its workflows need --tool and --force once.`;
  }
  const name = basename(root);
  const words = name.split(/[^A-Za-z0-9]+/).filter((word) => word !== "");
  const config = {
    project: words.join("-").toLowerCase() || "my-app",
    title: words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ") || "My app",
    ...(isFlutter && {
      record: "flutter test --tags flow",
      setup: "flutter pub get",
      screens: ["lib/*"],
      guarded: [
        "test/flutter_test_config.dart",
        "dart_test.yaml",
        "pubspec.yaml",
        "pubspec.lock",
        ".fvmrc",
      ],
    }),
  };
  const checked = readConfig(config);
  if (!checked.ok) throw new Error(`Made a wrong ${CONFIG_FILE}: ${JSON.stringify(checked)}`);
  await writeFile(file, `${JSON.stringify(config, null, 2)}\n`);
  return `Wrote ${CONFIG_FILE}. Check the title and the files it names.`;
}

async function ignore(root: string): Promise<string> {
  const file = join(root, ".gitignore");
  const text = await readFile(file, "utf8").catch(() => "");
  const lines = new Set(text.split(/\r?\n/).map((line) => line.trim()));
  const missing = ignored.filter((entry) => !lines.has(entry));
  if (missing.length === 0) return ".gitignore leaves out what is recorded.";
  await appendFile(
    file,
    `${text === "" || text.endsWith("\n") ? "" : "\n"}${missing.join("\n")}\n`,
  );
  return `Added ${missing.join(" and ")} to .gitignore.`;
}

async function writeWorkflows(
  git: Git,
  root: string,
  folder: string,
  { uses, isFlutter, force }: { uses: string; isFlutter: boolean; force: boolean },
): Promise<string[]> {
  const top = await git.text("rev-parse", "--show-toplevel");
  const branch = await mainBranch(git);
  const prepare = await prepareSteps(root, isFlutter);
  const said: string[] = [];
  for (const [name, template] of Object.entries(workflows)) {
    const path = `.github/workflows/${name}`;
    const file = join(top, path);
    const text = template
      .replaceAll("__FOLDER__", () => folder)
      .replaceAll("__TOOL__", () => uses)
      .replaceAll("__BRANCH__", () => branch)
      .replace(/^ *# __PREPARE__\n/m, () => prepare);
    const known = await readFile(file, "utf8").catch(() => undefined);
    if (known === text) {
      said.push(`${path} is up to date.`);
    } else if (known !== undefined && !force) {
      said.push(`${path} is there and different, so it stays. Replace it with --force.`);
    } else {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
      said.push(`Wrote ${path}.`);
    }
  }
  return said;
}

async function mainBranch(git: Git): Promise<string> {
  const remote = await git
    .text("symbolic-ref", "--short", "refs/remotes/origin/HEAD")
    .catch(() => "");
  if (remote !== "") return remote.replace(/^origin\//, "");
  const branches = await git.lines("branch", "--format=%(refname:short)");
  return ["main", "master"].find((name) => branches.includes(name)) ?? "main";
}

/** What has to be on the machine before the project's own `setup` can run. */
async function prepareSteps(root: string, isFlutter: boolean): Promise<string> {
  if (!isFlutter) {
    return step("# Install here what `setup` and `record` in goldenflows.json need.");
  }
  const action =
    "- uses: subosito/flutter-action@65e5822761c45b7f5db6a348c78e39e77e3ff2dc # v2.24.0";
  // Another Flutter draws other pictures, so the version is the project's own.
  if (await exists(join(root, ".fvmrc"))) {
    return step(
      "- name: Read the Flutter version",
      "  id: flutter",
      '  run: echo "version=$(jq -r .flutter .fvmrc)" >> "$GITHUB_OUTPUT"',
      action,
      "  with:",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub fills it in
      "    flutter-version: ${{ steps.flutter.outputs.version }}",
      "    cache: true",
    );
  }
  return step(
    "# Another Flutter draws other pictures: name one version here, with flutter-version.",
    action,
    "  with:",
    "    channel: stable",
    "    cache: true",
  );
}

const step = (...lines: string[]): string => lines.map((line) => `      ${line}\n`).join("");

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );
