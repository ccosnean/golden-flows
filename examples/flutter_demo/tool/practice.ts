// Judges every pull request in practices.ts, and fails when the report doesn't say what it has to.
//
// With --record it records them into .practice first, which takes most of the time. That only has to
// happen again when the app or the SDK changes, and the judging when the CLI does.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { type App, type Recorded, Repo, sideBySide, Workshop } from "./apps.ts";
import { type Practice, practices } from "./practices.ts";

/** What this reads of a report. */
interface Report {
  readonly verdict: string;
  readonly flows: readonly { readonly id: string; readonly judgement: string }[];
  readonly reduced: readonly { what: string; flow?: string; file?: string }[];
  readonly unchanged: readonly string[];
  readonly blind: readonly string[];
}

const PARTS = 3;
const recordings = fileURLToPath(new URL("../.practice", import.meta.url));
const workshop = await Workshop.open();

/** A recording in the parts that several computers would have made of it. */
async function split({ folder }: Recorded, into: string): Promise<string[]> {
  const parts = Array.from({ length: PARTS }, (_, part) => join(into, `part-${part}`));
  for (const part of parts) await cp(join(folder, "bundle.json"), join(part, "bundle.json"));
  const flows: string[] = [];
  for (const feature of await readdir(folder, { withFileTypes: true })) {
    if (!feature.isDirectory()) continue;
    for (const name of await readdir(join(folder, feature.name))) {
      flows.push(join(feature.name, name));
    }
  }
  for (const [at, flow] of flows.sort().entries()) {
    await cp(join(folder, flow), join(parts[at % PARTS] ?? "", flow), { recursive: true });
  }
  return parts;
}

function summary({ verdict, flows, reduced, unchanged, blind }: Report) {
  const judged = (judgement: string): string[] =>
    flows.filter((flow) => flow.judgement === judgement).map(({ id }) => id);
  const all = {
    unexpected: judged("unexpected"),
    expected: judged("expected"),
    new: judged("new"),
    undeclared: judged("undeclared"),
    reduced: reduced
      .map(({ what, flow, file }) => [what, flow ?? file].filter(Boolean).join(" "))
      .filter((text, at, texts) => texts.indexOf(text) === at),
    unchanged: [...unchanged],
    blind: [...blind],
  };
  return {
    verdict,
    ...Object.fromEntries(Object.entries(all).filter(([, list]) => list.length > 0)),
  };
}

const main: Practice["work"] = {};
/** Pull requests that do the same to the app share a recording. */
const works = [...new Set([main, ...practices.map(({ work }) => work)])];

/** Where the app of some work is kept, with its recording. */
const placeOf = (work: Practice["work"]): string => join(recordings, `${works.indexOf(work)}`);

async function recordAll(): Promise<void> {
  await rm(recordings, { recursive: true, force: true });
  await mkdir(recordings);
  await sideBySide(
    works.map((work) => async () => {
      const title = practices.find((one) => one.work === work)?.title ?? "The main branch";
      const app = await workshop.appWith(work, title);
      const { folder, complete } = await workshop.record(app);
      await cp(app.folder, join(placeOf(work), "app"), { recursive: true });
      await cp(folder, join(placeOf(work), "recording"), { recursive: true });
      await writeFile(join(placeOf(work), "complete.json"), JSON.stringify(complete));
      console.log(`Recorded: ${title}`);
    }),
  );
}

async function find(work: Practice["work"]): Promise<{ app: App; recorded: Recorded }> {
  const place = placeOf(work);
  const complete = JSON.parse(await readFile(join(place, "complete.json"), "utf8")) as boolean;
  return {
    app: { folder: join(place, "app") },
    recorded: { folder: join(place, "recording"), complete },
  };
}

async function judgeAll(): Promise<boolean> {
  const together = workshop.place("main");
  const repo = await Repo.create(join(together, "repo"), "../store");
  const by = { author: "Robin Vale", date: "2026-12-14T13:55:00Z" };
  const base = await find(main);
  await repo.commit(base.app, { ...by, message: "Open the shop" });
  await repo.cli(["build", base.recorded.folder, "--complete"]);

  const wrong: string[] = [];
  await sideBySide(
    practices.map(({ title, says, work, arrived, expected }, at) => async () => {
      const { app, recorded } = await find(work);
      const number = at + 1;
      // Each in a copy of its own, so none waits for another.
      const own = workshop.place(`pull-${number}`);
      await cp(together, own, { recursive: true });
      const branch = Repo.at(join(own, "repo"));
      const parts =
        arrived === undefined ? [recorded.folder] : (await split(recorded, own)).slice(0, arrived);
      await branch.pullRequest(app, parts, {
        ...by,
        number,
        title,
        complete: recorded.complete,
        ...(says !== undefined && { says: `\`\`\`flows\n${says}\n\`\`\`` }),
        ...(arrived !== undefined && { shards: PARTS }),
      });
      const report = await branch.cli(["report", `${number}`, "--json"]);
      const said = summary(JSON.parse(report) as Report);
      const same = isDeepStrictEqual(said, expected);
      console.log(`${same ? "✓" : "✗"} ${title}: ${said.verdict}`);
      if (same) return;
      wrong.push(title);
      console.error(`  expected ${JSON.stringify(expected)}\n  but got  ${JSON.stringify(said)}`);
    }),
  );
  return wrong.length === 0;
}

try {
  if (process.argv.includes("--record")) await recordAll();
  else if (!(await judgeAll())) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await workshop.close();
}
