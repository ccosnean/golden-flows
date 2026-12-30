import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { type ReadScope, readScope } from "@goldenflows/core";
import { StoreError } from "@goldenflows/store";
import { build } from "./commands/build.ts";
import { check, type Outcome } from "./commands/check.ts";
import { diff, diffPull } from "./commands/diff.ts";
import { importGit } from "./commands/import_git.ts";
import { init } from "./commands/init.ts";
import { merged } from "./commands/merged.ts";
import { buildPull, closePull, describePull, report } from "./commands/pull.ts";
import { release } from "./commands/release.ts";
import { serve } from "./commands/serve.ts";
import { stable } from "./commands/stable.ts";
import { validate } from "./commands/validate.ts";
import { setting } from "./env.ts";
import { exit, Failure } from "./failure.ts";
import { instructions } from "./generated/integrations.ts";
import { openProject } from "./project.ts";
import { reindexAll } from "./publish.ts";
import { version } from "./version.ts";
import type { Viewer } from "./viewer.ts";

const help = `Golden Flows: what an app looks like, journey by journey, and what changed.

  goldenflows init                       set up the project in this folder
      --tool <owner>/<repo>               with workflows for GitHub, which get this tool from there
      --branch <name>                     the branch the site shows, where work is merged: dev
      --force                             in the place of the workflows that are there
  goldenflows serve [--port 4400]        open the flows on this computer
  goldenflows check                      what your work changes, before you say it is done
      --scope "<flows>: <why>"            what is meant to change: checkout/*, or none. Repeat it
      --description <file>                or read that from a block called flows in this file
      --only <flows>                      record only these: checkout/*. Repeat it
      --since <commit>                    compare with this, not with where its branch was left
      --sheet <folder>                    write a picture of each difference, before and after
      --variant <name>                    draw this variant there, such as phone-dark. Repeat it
      --json                              as data
  goldenflows instructions               for agents: how to work with flows, from scope to report
  goldenflows stable [--times 2]         record the same code again and again, and name the flows
                                          that differ. --only as above, --remember for reports
  goldenflows stable <folder> <folder>…  the same with recordings that were made elsewhere
  goldenflows validate [folder]          check a recording
  goldenflows build [folder…] --complete store a recording as the build of a commit
      --shards <number>                   it was recorded in this many parts, a folder each
      --commit <commit>                   which one (the current one when left out)
      --complete                          every flow was recorded, so a missing one was removed
      --pull <number>                     it belongs to a pull request, not to the branch itself
      --title <text>, --url <address>     what to call the pull request, and where it is
      --description <file>                what its author wrote: a block called flows in it says
                                          which flows may change
  goldenflows report <number>            what a pull request changes, and whether it said so
      --json                              as data
      --description <file>                inside this description, in the place of the last report
      --failed <address>                  nothing was recorded: say so, and where to see why
  goldenflows describe <number>          its --description <file> or --title was edited: judge again
  goldenflows close <number>             a pull request was given up
  goldenflows merged [commit]            what a merge changed that no pull request had shown
  goldenflows release <tag> [--live]     mark what a tag shipped
  goldenflows diff <from> [to]           what changed between two versions, as Markdown
  goldenflows diff --pull <number>       what a pull request changes
  goldenflows import-git [--last <n>]    make builds from pictures committed to git
  goldenflows reindex                    compute the index again
  goldenflows host                       a site for your team, in your own Firebase project

Every command works on the project in this folder, which has a goldenflows.json.
Use --project <folder> for another one.
Builds are kept in a folder of the project. With a key in GOLDENFLOWS_API_KEY they go to the shared site
that file names in "site". An owner of the site generates keys in the settings of the project there.
--store or GOLDENFLOWS_STORE names another place: a folder, https://<site>/<project>, or
gs://<bucket>/<project> with an access token in GOLDENFLOWS_TOKEN or a gcloud that is signed in.

It ends with 0 when all is well, 1 when something was found (check: a change nobody said would
happen, less that is checked, or a flow that failed; merged and stable the same way), and 2 when it was called wrong.
`;

const options = {
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" },
  project: { type: "string" },
  store: { type: "string" },
  tool: { type: "string" },
  branch: { type: "string" },
  force: { type: "boolean" },
  complete: { type: "boolean" },
  commit: { type: "string" },
  pull: { type: "string" },
  title: { type: "string" },
  url: { type: "string" },
  description: { type: "string" },
  json: { type: "boolean" },
  failed: { type: "string" },
  shards: { type: "string" },
  scope: { type: "string", multiple: true },
  only: { type: "string", multiple: true },
  since: { type: "string" },
  sheet: { type: "string" },
  variant: { type: "string", multiple: true },
  times: { type: "string" },
  remember: { type: "boolean" },
  live: { type: "boolean" },
  last: { type: "string" },
  port: { type: "string" },
} as const;

type Values = ReturnType<typeof parse>["values"];

/** Only `serve` needs the viewer, so only that opens it. */
export type OpenViewer = () => Promise<Viewer>;

interface Command {
  /** How many arguments it takes. */
  readonly takes: readonly [least: number, most: number];
  readonly options: readonly (keyof typeof options)[];
  readonly run: (
    args: readonly string[],
    values: Values,
    viewer: OpenViewer,
  ) => Promise<string | Outcome>;
}

const project = ({ project, store }: Values) =>
  openProject(project ?? process.cwd(), store ?? (setting("STORE") || undefined));

const commands: Record<string, Command> = {
  init: {
    takes: [0, 0],
    options: ["tool", "branch", "force"],
    run: async (_, { project = process.cwd(), tool, branch, force = false }) =>
      init(project, {
        force,
        ...(tool !== undefined && { tool }),
        ...(branch !== undefined && { branch }),
      }),
  },
  check: {
    takes: [0, 0],
    options: ["scope", "description", "only", "since", "sheet", "variant", "json"],
    run: async (
      _,
      { scope, description, only, since, sheet, variant = [], json = false, ...values },
    ) =>
      check(await project(values), {
        only: patterns(only),
        scope: await scopeOf(scope, description),
        json,
        ...(since !== undefined && { since }),
        ...(sheet !== undefined && { sheet }),
        variants: variant,
        progress: (message) => console.error(message),
      }),
  },
  instructions: {
    takes: [0, 0],
    options: [],
    run: async () => instructions.trimEnd(),
  },
  stable: {
    takes: [0, 100],
    options: ["times", "only", "remember"],
    run: async (recordings, { times = "2", only, remember = false, ...values }) =>
      stable(await project(values), {
        recordings,
        times: wholeNumber("--times", times),
        only: patterns(only),
        remember,
        progress: (message) => console.error(message),
      }),
  },
  validate: {
    takes: [0, 1],
    options: [],
    run: async ([folder], values) => validate(folder ?? (await project(values)).recording),
  },
  build: {
    takes: [0, 100],
    options: ["complete", "shards", "commit", "pull", "title", "url", "description"],
    run: async (folders, { pull, title, url, description, shards, ...values }) => {
      const opened = await project(values);
      const options = {
        recordings: folders.length > 0 ? folders : [opened.recording],
        ...(shards !== undefined && { shards: wholeNumber("--shards", shards) }),
        commit: values.commit ?? "HEAD",
        complete: values.complete ?? false,
      };
      if (pull !== undefined) {
        return buildPull(opened, {
          ...options,
          number: pullNumber(pull),
          ...(title && { title }),
          ...(url && { url: webAddress("--url", url) }),
          ...(description && { description: await readText(description) }),
        });
      }
      if (title !== undefined || url !== undefined || description !== undefined) {
        throw new Failure(
          "--title, --url and --description belong to a pull request: add --pull.",
          exit.usage,
        );
      }
      return build(opened, options);
    },
  },
  report: {
    takes: [1, 1],
    options: ["json", "description", "failed"],
    run: async ([number = ""], { json = false, description, failed, ...values }) =>
      report(await project(values), pullNumber(number), {
        json,
        ...(failed && { failed: webAddress("--failed", failed) }),
        ...(description && { description: await readText(description) }),
      }),
  },
  describe: {
    takes: [1, 1],
    options: ["title", "description"],
    run: async ([number = ""], { title, description, ...values }) => {
      if (description === undefined) {
        throw new Failure("Say what its author wrote: --description <file>", exit.usage);
      }
      return describePull(await project(values), pullNumber(number), {
        ...(title && { title }),
        description: await readText(description),
      });
    },
  },
  merged: {
    takes: [0, 1],
    options: [],
    run: async ([commit = "HEAD"], values) => merged(await project(values), commit),
  },
  close: {
    takes: [1, 1],
    options: [],
    run: async ([number = ""], values) => closePull(await project(values), pullNumber(number)),
  },
  release: {
    takes: [1, 1],
    options: ["live"],
    run: async ([tag = ""], values) =>
      release(await project(values), { tag, live: values.live ?? false }),
  },
  diff: {
    takes: [0, 2],
    options: ["pull"],
    run: async ([from, to], values) => {
      if ((from === undefined) === (values.pull === undefined)) {
        throw new Failure("Give either a version or --pull <number>.", exit.usage);
      }
      const opened = await project(values);
      return from === undefined
        ? diffPull(opened, pullNumber(values.pull ?? ""))
        : diff(opened, from, to);
    },
  },
  "import-git": {
    takes: [0, 0],
    options: ["last"],
    run: async (_, values) =>
      importGit(await project(values), {
        ...(values.last !== undefined && { last: wholeNumber("--last", values.last) }),
        progress: (message) => console.error(message),
      }),
  },
  reindex: {
    takes: [0, 0],
    options: [],
    run: async (_, values) => reindexAll(await project(values)),
  },
  serve: {
    takes: [0, 0],
    options: ["port"],
    run: async (_, values, openViewer) => {
      const { url } = await serve(await project(values), {
        viewer: await openViewer(),
        ...(values.port !== undefined && { port: wholeNumber("--port", values.port) }),
      });
      return `The flows are at ${url}\nPress Ctrl+C to stop.`;
    },
  },
};

/** Runs a command and returns the exit code. */
export async function main(argv: readonly string[], openViewer: OpenViewer): Promise<number> {
  try {
    if (argv[0] === "host") {
      throw new Failure(
        "This command can't host a site. The package on npm can: npx goldenflows host",
        exit.usage,
      );
    }
    const { values, positionals } = parse(argv);
    const [name, ...args] = positionals;
    if (values.version) {
      console.log(version);
      return exit.ok;
    }
    if (values.help || name === undefined) {
      console.log(help);
      return values.help ? exit.ok : exit.usage;
    }
    const command = Object.hasOwn(commands, name) ? commands[name] : undefined;
    if (command === undefined) {
      throw new Failure(`"${name}" is not a command. See goldenflows --help`, exit.usage);
    }
    const [least, most] = command.takes;
    if (args.length < least || args.length > most) {
      throw new Failure(
        `goldenflows ${name} was given ${args.length} arguments. See goldenflows --help`,
        exit.usage,
      );
    }
    for (const option of Object.keys(values) as (keyof typeof options)[]) {
      if (option !== "project" && option !== "store" && !command.options.includes(option)) {
        throw new Failure(`goldenflows ${name} has no --${option}.`, exit.usage);
      }
    }
    const result = await command.run(args, values, openViewer);
    const { text, code } = typeof result === "string" ? { text: result, code: exit.ok } : result;
    console.log(text);
    return code;
  } catch (error) {
    if (error instanceof Failure) {
      console.error(error.message);
      return error.code;
    }
    if (error instanceof StoreError) {
      console.error(error.message);
      return exit.failed;
    }
    throw error;
  }
}

function parse(argv: readonly string[]) {
  try {
    return parseArgs({ args: [...argv], options, allowPositionals: true, strict: true });
  } catch (error) {
    throw new Failure(`${(error as Error).message}\nSee goldenflows --help`, exit.usage);
  }
}

/** `--only a/*,b/c --only d/*` */
const patterns = (values: readonly string[] | undefined): string[] =>
  (values ?? [])
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter((value) => value !== "");

/** What was said to change: on the command line, or in a description. */
async function scopeOf(
  lines: readonly string[] | undefined,
  description: string | undefined,
): Promise<ReadScope | undefined> {
  if (lines === undefined) {
    return description === undefined ? undefined : readScope(await readText(description));
  }
  if (description !== undefined) {
    throw new Failure("Give either --scope or --description.", exit.usage);
  }
  const scope = readScope(`\`\`\`flows\n${lines.join("\n")}\n\`\`\``);
  const [unread] = scope?.unread ?? [];
  if (unread === undefined) return scope;
  throw new Failure(`--scope "${unread}" is not "<feature>/<flow>: why", or none.`, exit.usage);
}

async function readText(file: string): Promise<string> {
  return readFile(file, "utf8").catch(() => {
    throw new Failure(`${file} can't be read.`, exit.usage);
  });
}

function pullNumber(value: string): number {
  if (!/^[1-9]\d{0,8}$/.test(value)) {
    throw new Failure(`"${value}" is not the number of a pull request.`, exit.usage);
  }
  return Number(value);
}

function webAddress(option: string, value: string): string {
  if (!/^https?:\/\//.test(value)) {
    throw new Failure(`${option} needs an http or https address, not "${value}".`, exit.usage);
  }
  return value;
}

function wholeNumber(option: string, value: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new Failure(`${option} needs a whole number, not "${value}".`, exit.usage);
  }
  return number;
}
