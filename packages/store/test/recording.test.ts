import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  type BuildFacts,
  buildRecording,
  builtCommits,
  computeMain,
  joinRecordings,
  MemoryStore,
  mainBuilds,
  mainRef,
  putBuild,
  putRef,
  type Recording,
  readRecording,
  releaseRefs,
} from "../src/index.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "golden-flows-recording-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function write(path: string, content: string | Uint8Array): Promise<void> {
  const file = join(root, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

const picture = PNG.sync.write(new PNG({ width: 4, height: 8 }));
const size = { width: 4, height: 8, density: 1 };
const bundle = {
  schema: 2,
  sdk: { name: "test", version: "1" },
  renderer: { family: "linux/test", versions: { test: "1" } },
  axes: [{ id: "device", options: [{ id: "phone" }, { id: "tablet" }] }],
  variants: {
    phone: { ...size, options: { device: "phone" } },
    tablet: { ...size, options: { device: "tablet" } },
  },
  defaultVariant: "phone",
};
const flow = {
  schema: 2,
  feature: "account",
  name: "home",
  title: "Home",
  kind: "happy",
  // The same picture twice, as an action that changes nothing has.
  steps: [
    { name: "home", image: "01.png", action: { text: "Tap" } },
    { name: "still_home", image: "01.png" },
  ],
};

async function writeRecording(): Promise<void> {
  await write("bundle.json", JSON.stringify(bundle));
  await write("account/home/flow.json", JSON.stringify(flow));
  await write("account/home/01.png", picture);
  await write("account/home/tablet/flow.json", JSON.stringify({ ...flow, variant: "tablet" }));
  await write("account/home/tablet/01.png", picture);
}

async function problems(): Promise<readonly string[]> {
  const result = await readRecording(root);
  return result.ok ? [] : result.problems;
}

it("reads every flow and variant", async () => {
  await writeRecording();
  const result = await readRecording(root);
  if (!result.ok) throw new Error(result.problems.join());
  expect(
    result.recording.flows.map(({ folder, variant }) => [relative(root, folder), variant]),
  ).toEqual([
    ["account/home", "phone"],
    ["account/home/tablet", "tablet"],
  ]);
});

it("joins the parts of a recording, and refuses parts that don't belong together", async () => {
  await writeRecording();
  const result = await readRecording(root);
  if (!result.ok) throw new Error(result.problems.join());
  const { bundle: made, flows } = result.recording;
  const part = (...some: number[]): Recording => ({
    bundle: made,
    flows: flows.filter((_, at) => some.includes(at)),
  });
  expect(joinRecordings([part(0), part(1)])).toEqual(result.recording);
  expect(() => joinRecordings([part(0, 1), part(1)])).toThrow(
    "account/home, tablet is in two parts",
  );
  const other = { ...made, renderer: { family: "macos/test", versions: {} } };
  expect(() => joinRecordings([part(0), { ...part(1), bundle: other }])).toThrow(
    "not recorded the",
  );
  expect(() => joinRecordings([])).toThrow("There is no recording");
});

it("refuses a document that is far too large", async () => {
  await writeRecording();
  await write("account/home/flow.json", " ".repeat(6 * 1024 * 1024));
  expect(await problems()).toContain("account/home/flow.json is larger than 5 MB");
});

it("names everything that is wrong", async () => {
  expect(await problems()).toEqual(["bundle.json is missing"]);
  await writeRecording();
  await write("account/home/02.png", picture);
  await rm(join(root, "account/home/01.png"));
  await write("account/other/flow.json", JSON.stringify({ ...flow, variant: "watch" }));
  await write("account/broken/flow.json", "{");
  expect(await problems()).toEqual([
    "account/broken/flow.json is not JSON",
    "account/home/01.png is missing",
    "account/home/02.png belongs to no step",
    "account/other holds the flow account/home/watch",
    'account/other/flow.json: "watch" is not a variant in bundle.json',
    "account/other/01.png is missing",
  ]);
  await expect(readRecording(join(root, "nowhere"))).rejects.toThrow("Record the flows first");
});

it("refuses a recording without flows or with a broken bundle", async () => {
  await write("bundle.json", JSON.stringify(bundle));
  expect(await problems()).toEqual(["it has no flows"]);
  await write("bundle.json", JSON.stringify({ ...bundle, defaultVariant: "watch" }));
  expect((await problems())[0]).toContain("bundle.json $.defaultVariant");
});

it("builds a recording, and finds it again in the order of the commits", async () => {
  await writeRecording();
  const result = await readRecording(root);
  if (!result.ok) throw new Error(result.problems.join());
  const store = new MemoryStore();
  const date = "2026-01-01T10:00:00Z";
  const facts = (letter: string, ancestors: string[]): BuildFacts => ({
    project: "shop",
    created: date,
    commit: { sha: letter.repeat(40), date },
    ancestors,
    complete: true,
  });
  expect(await mainBuilds(store)).toEqual({ line: [], outside: [] });
  const first = await buildRecording(store, result.recording, facts("a", []));
  expect(first.coverage).toEqual([
    { variant: "phone", complete: true },
    { variant: "tablet", complete: true },
  ]);
  await putBuild(store, first);
  const second = await putBuild(
    store,
    await buildRecording(store, result.recording, facts("b", ["a".repeat(40)])),
  );
  const ref = { schema: 2, commit: "b".repeat(40), updated: date } as const;
  await putRef(store, "refs/main.json", { ...ref, type: "main", name: "main", build: second.id });
  await putRef(store, "refs/releases/v1.json", { ...ref, type: "release", name: "v1" });

  expect((await mainRef(store))?.build).toBe(second.id);
  expect(await builtCommits(store)).toEqual(new Set(["a".repeat(40), "b".repeat(40)]));
  expect((await mainBuilds(store)).line).toHaveLength(2);
  expect((await releaseRefs(store)).map(({ name }) => name)).toEqual(["v1"]);
  const draft = { id: "d".repeat(64), build: { ...first, draft: true } };
  const line = await computeMain(store, { project: { id: "shop", title: "Shop" }, draft });
  expect(line?.index.versions.map(({ label }) => label)).toEqual(["aaaaaaa", "v1", "Draft"]);
  expect(line?.index.flows[0]?.variants["phone"]?.versions).toEqual([0]);
});
