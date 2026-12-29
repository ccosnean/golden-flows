import { access, appendFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { readConfig } from "@goldenflows/core";
import { exit, Failure } from "../failure.ts";
import { workflows } from "../generated/integrations.ts";
import { Git } from "../git.ts";
import { CONFIG_FILE, OLD_CONFIG_FILE, openProject } from "../project.ts";
import { version } from "../version.ts";

const SETUP = "integrations/github/setup";
const ignored = [".goldenflows/"];
/** What did the same before 0.4, in `.github/workflows`. */
const oldWorkflows = ["judge", "main", "record", "recording", "release", "stable"].map(
  (name) => `flows-${name}.yml`,
);

const step = (...lines: string[]): string => lines.map((line) => `      ${line}\n`).join("");

const FLUTTER =
  "- uses: subosito/flutter-action@65e5822761c45b7f5db6a348c78e39e77e3ff2dc # v2.24.0";
const NOT_FLUTTER = step("# Install here what `setup` and `record` in goldenflows.json need.");
const NAMED_FLUTTER = step(
  "- name: Read the Flutter version",
  "  id: flutter",
  '  run: echo "version=$(jq -r .flutter .fvmrc)" >> "$GITHUB_OUTPUT"',
  FLUTTER,
  "  with:",
  // biome-ignore lint/suspicious/noTemplateCurlyInString: GitHub fills it in
  "    flutter-version: ${{ steps.flutter.outputs.version }}",
  "    cache: true",
);
const ANY_FLUTTER = step(
  "# Another Flutter draws other pictures: name one version here, with flutter-version.",
  FLUTTER,
  "  with:",
  "    channel: stable",
  "    cache: true",
);

export interface InitOptions {
  /** The repo of this tool on GitHub, with a version when it isn't this one: `owner/repo@v1.0.0`. */
  readonly tool?: string;
  /** The branch the site shows. The one in goldenflows.json, or the default branch, when left out. */
  readonly branch?: string;
  /** Workflows that are there already are written again. */
  readonly force: boolean;
}

/** Sets up a project: its goldenflows.json, what git leaves out, and the workflows. */
export async function init(folder: string, options: InitOptions): Promise<string> {
  const { tool, force } = options;
  const root = resolve(folder);
  const git = new Git(root);
  const place = await placeOf(git);
  const isFlutter = await exists(join(root, "pubspec.yaml"));
  const { branch: wanted } = options;
  if (wanted !== undefined && !/^[A-Za-z0-9_][A-Za-z0-9._/-]*$/.test(wanted)) {
    throw new Failure(
      `--branch needs the name of a branch, such as dev, not "${wanted}".`,
      exit.usage,
    );
  }
  const { branch, text } = await writeConfig(root, git, isFlutter, options);
  const said = [
    ...text,
    await ignore(root),
    ...(tool === undefined
      ? []
      : await writeWorkflows(git, root, place, {
          uses: usesOf(tool),
          isFlutter,
          branch,
          force,
        })),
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
        "secret GOLDENFLOWS_API_KEY of the repository. " +
        `Then merge the workflows into ${branch}: that publishes the first version.`,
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

/** Writes goldenflows.json, or gives the one that is there its new name and its branch. */
async function writeConfig(
  root: string,
  git: Git,
  isFlutter: boolean,
  options: InitOptions,
): Promise<{ branch: string; text: string[] }> {
  const file = join(root, CONFIG_FILE);
  const text: string[] = [];
  const old = join(root, OLD_CONFIG_FILE);
  if (await exists(file)) {
    text.push(`${CONFIG_FILE} is there already.`);
  } else if (await exists(old)) {
    await rename(old, file);
    text.push(
      `${OLD_CONFIG_FILE} is called ${CONFIG_FILE} now. Its workflows need --tool and --force once.`,
    );
  }
  const known = text.length > 0 ? (await openProject(root)).config.branches?.[0] : undefined;
  const branch = options.branch ?? known ?? (await mainBranch(git));
  const follows = `The site shows the flows of ${branch}. Another one? Add --branch <name> --force.`;
  if (text.length > 0) {
    // Only what needs it: the workflows name the branch too, and an older version doesn't know the setting.
    if (branch !== known && (options.tool !== undefined || options.branch !== undefined)) {
      await writeFile(file, withBranch(await readFile(file, "utf8"), branch));
    }
    return { branch, text: [...text, follows] };
  }
  const name = basename(root);
  const words = name.split(/[^A-Za-z0-9]+/).filter((word) => word !== "");
  const config = {
    project: words.join("-").toLowerCase() || "my-app",
    title: words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ") || "My app",
    branches: [branch],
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
  return {
    branch,
    text: [`Wrote ${CONFIG_FILE}. Check the title and the files it names.`, follows],
  };
}

/** The settings with this branch. The rest stays as someone wrote it. */
function withBranch(text: string, branch: string): string {
  const setting = `"branches": [${JSON.stringify(branch)}]`;
  const there = /"branches"\s*:\s*\[[^\]]*\]/;
  return there.test(text)
    ? text.replace(there, () => setting)
    : text.replace(/\s*\}\s*$/, () => `,\n  ${setting}\n}\n`);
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
  {
    uses,
    isFlutter,
    branch,
    force,
  }: { uses: string; isFlutter: boolean; branch: string; force: boolean },
): Promise<string[]> {
  const top = await git.text("rev-parse", "--show-toplevel");
  const at = (name: string): string => join(top, ".github/workflows", name);
  const old: string[] = [];
  for (const name of oldWorkflows) if (await exists(at(name))) old.push(name);
  if (old.length > 0 && !force) {
    return [
      `The workflows from before are there: ${old.join(", ")}. Both would run, so nothing was written. ` +
        "Replace them with --force.",
    ];
  }
  const own = await ownSteps([at("goldenflows-check-pull-request.yml"), at("flows-recording.yml")]);
  const prepare = own ?? (await prepareSteps(root, isFlutter));
  const said = own === undefined ? [] : ["Kept your own steps from before `setup`."];
  for (const [name, template] of Object.entries(workflows)) {
    const path = `.github/workflows/${name}`;
    const file = at(name);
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
  for (const name of old) {
    const path = `.github/workflows/${name}`;
    // What git has can be brought back. Anything else would be gone.
    if ((await git.text("status", "--porcelain", "--", at(name))) !== "") {
      said.push(
        `${path} has changes that git doesn't have, so it stays. Delete it: both would run.`,
      );
    } else {
      await rm(at(name));
      said.push(`Removed ${path}. Did you change it? \`git diff\` has what was in it.`);
    }
  }
  return said;
}

/** Between the checkout and `setup`, where a project puts what else it needs. */
const PREPARE = /persist-credentials: false\n([\s\S]*?) {6}- name: Set up\n/;

/** The steps that someone wrote there. Undefined when they are as `init` wrote them. */
async function ownSteps(files: readonly string[]): Promise<string | undefined> {
  for (const file of files) {
    const text = await readFile(file, "utf8").catch(() => "");
    const steps = PREPARE.exec(text)?.[1];
    if (steps === undefined) continue;
    // An older version of an action is not someone's own.
    const plain = (some: string): string => some.replace(/@[0-9a-f]{40} # \S+/g, "");
    return [NOT_FLUTTER, NAMED_FLUTTER, ANY_FLUTTER].some((one) => plain(one) === plain(steps))
      ? undefined
      : steps;
  }
  return undefined;
}

async function mainBranch(git: Git): Promise<string> {
  const remote = await git
    .text("symbolic-ref", "--short", "refs/remotes/origin/HEAD")
    .catch(() => "");
  if (remote !== "") return remote.replace(/^origin\//, "");
  // One that has no commit yet isn't listed.
  const branches = await git.lines("branch", "--format=%(refname:short)");
  return ["main", "master"].find((name) => branches.includes(name)) ?? "main";
}

/** What has to be on the machine before the project's own `setup` can run. */
async function prepareSteps(root: string, isFlutter: boolean): Promise<string> {
  if (!isFlutter) return NOT_FLUTTER;
  // Another Flutter draws other pictures, so the version is the project's own.
  return (await exists(join(root, ".fvmrc"))) ? NAMED_FLUTTER : ANY_FLUTTER;
}

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );
