import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Build, type Flow, type Ref, readPulls, readReport } from "@golden-flows/core";
import { PNG } from "pngjs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  computeMain,
  computePull,
  FolderStore,
  MemoryStore,
  mapInTurns,
  putBuild,
  putFlow,
  putPicture,
  putRef,
  putReport,
  readDocument,
  readStoredFlow,
  type Store,
  writeLine,
  writePullList,
} from "../src/index.ts";
import { FakeBucket } from "./fake_bucket.ts";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const text = (content: Uint8Array | undefined): string => new TextDecoder().decode(content);

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "golden-flows-store-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const bucket = new FakeBucket();
beforeAll(() => bucket.start());
afterAll(() => bucket.stop());
beforeEach(() => bucket.empty());

describe.each<[string, () => Store]>([
  ["FolderStore", () => new FolderStore(root)],
  ["MemoryStore", () => new MemoryStore()],
  ["BucketStore", () => bucket.store("gs://flows/shop")],
])("%s", (_name, make) => {
  it("keeps files by path", async () => {
    const store = make();
    expect(await store.read("refs/main.json")).toBeUndefined();
    expect(await store.has("refs/main.json")).toBe(false);
    expect(await store.list("refs/")).toEqual([]);
    await store.write("refs/main.json", bytes("one"));
    await store.write("refs/main.json", bytes("two"));
    await store.write("refs/releases/v1.json", bytes("v1"));
    await store.write("index/main.json", bytes("index"));
    expect(text(await store.read("refs/main.json"))).toBe("two");
    expect(await store.has("refs/main.json")).toBe(true);
    expect(await store.list("refs/")).toEqual(["refs/main.json", "refs/releases/v1.json"]);
    expect(await store.list("refs/r")).toEqual(["refs/releases/v1.json"]);
    expect(await store.list("")).toHaveLength(3);
  });

  it.each(["../x", "/etc/passwd", "a/../../b", "a//b", "", "a\\b", "."])(
    "refuses the path %j",
    async (path) => {
      const store = make();
      await expect(store.read(path)).rejects.toThrow("not a path");
      await expect(store.write(path, bytes(""))).rejects.toThrow("not a path");
      await expect(store.has(path)).rejects.toThrow("not a path");
    },
  );
});

it("leaves no half of a file behind when a write fails", async () => {
  const store = new FolderStore(root);
  await store.write("a/b", bytes("a file where a folder is wanted"));
  await expect(store.write("a", bytes("x"))).rejects.toThrow();
  expect(await readdir(root)).toEqual(["a"]);
  await writeFile(join(root, "a/unfinished.tmp"), "");
  expect(await store.list("")).toEqual(["a/b"]);
});

it("keeps what is written on top of another store to itself", async () => {
  const base = new FolderStore(root);
  await base.write("a", bytes("base"));
  const top = new MemoryStore(base);
  await top.write("b", bytes("top"));
  expect(text(await top.read("a"))).toBe("base");
  expect(await top.has("a")).toBe(true);
  expect(await top.list("")).toEqual(["a", "b"]);
  expect(await base.list("")).toEqual(["a"]);
});

const png = (shade: number, options: { filterType?: number } = {}): Buffer => {
  const picture = new PNG({ width: 4, height: 8 });
  picture.data.fill(shade);
  return PNG.sync.write(picture, options);
};

describe("pictures", () => {
  it("knows two files that show the same", async () => {
    const store = new MemoryStore();
    const plain = await putPicture(store, "a.png", png(80, { filterType: 0 }));
    const filtered = await putPicture(store, "a.png", png(80, { filterType: 4 }));
    expect(plain.picture).toEqual(filtered.picture);
    expect(plain.picture).toMatchObject({ width: 4, height: 8 });
    expect(plain.image).not.toBe(filtered.image);
    expect((await putPicture(store, "a.png", png(81))).picture).not.toEqual(plain.picture);
  });

  it("refuses a file that is no picture, and takes WebP as it is", async () => {
    const store = new MemoryStore();
    await expect(putPicture(store, "pay/01.png", bytes("no"))).rejects.toThrow("pay/01.png is not");
    const webp = bytes("RIFF\0\0\0\0WEBPVP8 ");
    expect(await putPicture(store, "a.webp", webp)).not.toHaveProperty("picture");
    await expect(putPicture(store, "a.webp", bytes("<script>"))).rejects.toThrow("not a WebP");
  });

  it("refuses a picture that would fill the memory, before it opens it", async () => {
    const store = new MemoryStore();
    const huge = Buffer.from(png(1));
    huge.writeUInt32BE(60_000, 16);
    huge.writeUInt32BE(60_000, 20);
    await expect(putPicture(store, "pay/01.png", huge)).rejects.toThrow("million pixels");
    const long = new Uint8Array(21 * 1024 * 1024);
    await expect(putPicture(store, "pay/01.png", long)).rejects.toThrow("larger than 20 MB");
  });
});

describe("documents", () => {
  const flow: Flow = {
    schema: 2,
    feature: "account",
    name: "home",
    title: "Home",
    kind: "happy",
    steps: [{ name: "home", image: "01_home.png" }],
  };

  it("stores a flow once, whatever the order of its fields", async () => {
    const store = new MemoryStore();
    const pictures = new Map([["01_home.png", await putPicture(store, "01_home.png", png(1))]]);
    const id = await putFlow(store, flow, pictures);
    const { schema, ...rest } = flow;
    expect(await putFlow(store, { ...rest, schema }, pictures)).toBe(id);
    expect((await readStoredFlow(store, id)).steps[0]?.image).toMatch(/^[0-9a-f]{64}\.png$/);
    await expect(putFlow(store, flow, new Map())).rejects.toThrow("01_home.png is missing");
    await expect(readStoredFlow(store, "f".repeat(64))).rejects.toThrow("store is damaged");
  });

  it("says which file is wrong", async () => {
    const store = new MemoryStore();
    await store.write("x.json", bytes("{"));
    const refuse = () => ({ ok: false as const, problems: [{ path: "$", message: "is odd" }] });
    await expect(readDocument(store, "x.json", refuse)).rejects.toThrow(
      "x.json in the store is not",
    );
    await store.write("x.json", bytes("{}"));
    await expect(readDocument(store, "x.json", refuse)).rejects.toThrow("$: is odd");
  });

  it("publishes a line, and refuses a build that is wrong", async () => {
    const store = new MemoryStore();
    const project = { id: "shop", title: "Shop" };
    expect(await computeMain(store, { project })).toBeUndefined();
    const picture = await putPicture(store, "01_home.png", png(1));
    const document = await putFlow(store, flow, new Map([["01_home.png", picture]]));
    const date = "2026-01-01T10:00:00Z";
    const build: Build = {
      schema: 2,
      project: "shop",
      created: date,
      commit: { sha: "a".repeat(40), date },
      ancestors: [],
      sdk: { name: "test", version: "1" },
      renderer: { family: "linux/test", versions: { test: "1" } },
      variants: { phone: { width: 4, height: 8, density: 1 } },
      defaultVariant: "phone",
      coverage: [{ variant: "phone", complete: true }],
      flows: { "account/home": { phone: document } },
    };
    await expect(putBuild(store, { ...build, defaultVariant: "x" })).rejects.toThrow(
      "build is wrong",
    );
    const { id } = await putBuild(store, build);
    const main = { type: "main", name: "main", commit: "a".repeat(40), build: id } as const;
    await putRef(store, "refs/main.json", { schema: 2, ...main, updated: date });
    const line = await computeMain(store, { project });
    if (line === undefined) throw new Error("no line");
    await writeLine(store, line);
    expect(await store.list("index/")).toEqual(["index/main.json"]);
    expect(await store.has(`objects/${line.index.search}.json`)).toBe(true);
  });
});

describe("pull requests", () => {
  const date = "2026-01-01T10:00:00Z";
  const project = { id: "shop", title: "Shop" };

  async function buildOf(store: Store, letter: string, shades: Record<string, number>) {
    const flows: Build["flows"] = {};
    for (const [name, shade] of Object.entries(shades)) {
      const picture = await putPicture(store, "01_home.png", png(shade));
      const flow: Flow = {
        schema: 2,
        feature: "account",
        name,
        title: name,
        kind: "happy",
        steps: [{ name: "home", image: "01_home.png" }],
      };
      flows[`account/${name}`] = {
        phone: await putFlow(store, flow, new Map([["01_home.png", picture]])),
      };
    }
    const build: Build = {
      schema: 2,
      project: "shop",
      created: date,
      commit: { sha: letter.repeat(40), date },
      ancestors: [],
      sdk: { name: "test", version: "1" },
      renderer: { family: "linux/test", versions: { test: "1" } },
      variants: { phone: { width: 4, height: 8, density: 1 } },
      defaultVariant: "phone",
      coverage: [{ variant: "phone", complete: true }],
      flows,
    };
    return build;
  }

  it("are lines of their own, that never reach the main one", async () => {
    const store = new MemoryStore();
    const base = await putBuild(store, await buildOf(store, "a", { home: 1, old: 1 }));
    const work = await buildOf(store, "b", { home: 2, added: 1 });
    const head = await putBuild(store, work, { preview: true });
    const main = { type: "main", name: "main", commit: "a".repeat(40), build: base.id } as const;
    await putRef(store, "refs/main.json", { schema: 2, ...main, updated: date });
    const ref: Ref = {
      schema: 2,
      type: "pull",
      name: "7",
      commit: "b".repeat(40),
      build: head.id,
      baseline: base.id,
      updated: date,
    };
    const { line, changes, report } = await computePull(store, { project, ref });
    expect(report).toMatchObject({ pull: 7, verdict: "reduced" });
    await putReport(store, 7, report);
    expect(await readDocument(store, "index/pull-7-report.json", readReport)).toEqual(report);
    expect(line.index).toMatchObject({ line: "pull-7", versions: [{}, {}] });
    expect(changes).toEqual({ changed: 1, new: 1, removed: 1 });
    expect(await computeMain(store, { project })).toMatchObject({
      outside: 0,
      index: { versions: [{ build: base.id }] },
    });

    await putRef(store, "refs/pulls/7.json", ref);
    const newer = { title: "Newer", author: "Robin", url: "https://example.com/8", changes };
    await putRef(store, "refs/pulls/8.json", {
      ...{ ...ref, ...newer, name: "8", state: "closed" },
      updated: "2026-01-02T10:00:00Z",
    });
    await writePullList(store);
    expect((await readDocument(store, "index/pulls.json", readPulls))?.pulls).toEqual([
      { number: 8, state: "closed", updated: "2026-01-02T10:00:00Z", ...newer },
      {
        number: 7,
        title: "Pull request 7",
        state: "open",
        updated: date,
        changes: { changed: 0, new: 0, removed: 0 },
      },
    ]);

    const lost = { ...ref, baseline: "f".repeat(64) };
    await expect(computePull(store, { project, ref: lost })).rejects.toThrow("Build it again");
  });
});

it("works through a list a few at a time and keeps the order", async () => {
  let running = 0;
  let most = 0;
  const doubled = await mapInTurns(
    Array.from({ length: 100 }, (_, at) => at),
    async (at) => {
      most = Math.max(most, ++running);
      await Promise.resolve();
      running--;
      return at * 2;
    },
  );
  expect(doubled[99]).toBe(198);
  expect(most).toBeLessThanOrEqual(32);
});
