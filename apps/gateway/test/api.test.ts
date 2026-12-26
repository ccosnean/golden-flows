import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { SiteStore } from "@golden-flows/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGateway, SESSION_COOKIE } from "../src/app.ts";
import type { Key, ProjectSettings } from "../src/wire.ts";
import { bytes, MemoryDocuments, MemoryFiles } from "./memory.ts";

const SITE = "https://flows.example";
const sha = (content: Uint8Array): string => createHash("sha256").update(content).digest("hex");
const sample = (name: string): Uint8Array => {
  const file = new URL(`../../../spec/conformance/${name}.json`, import.meta.url);
  return bytes(JSON.stringify(JSON.parse(readFileSync(file, "utf8")).document));
};

let documents: MemoryDocuments;
let files: MemoryFiles;
let handle: ReturnType<typeof createGateway>;
beforeEach(() => {
  documents = new MemoryDocuments({ "owners/olive@example.com": {}, "access/ed@example.com": {} });
  files = new MemoryFiles({ "shop/refs/main.json": "{}", "web/refs/main.json": "{}" });
  handle = createGateway({
    auth: {
      verifyIdToken: () => Promise.reject(new Error("no")),
      createSessionCookie: () => Promise.reject(new Error("no")),
      verifySessionCookie: async (uid) => ({
        uid,
        email: `${uid}@example.com`,
        email_verified: true,
      }),
    },
    google: async () => ({}),
    documents,
    files,
    // Long, so that what is changed on the page has to count at once by itself.
    keepMs: 60_000,
    title: "Our flows",
    viewer: async () => bytes("viewer"),
    login: async () => bytes("sign in"),
    loginPolicy: "",
  });
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => handle(new Request(url, init)));
});
afterEach(() => vi.unstubAllGlobals());

/** What a page of the site asks for, by someone who is signed in. */
const as = (person: string, method: string, path: string, body?: object, headers = {}) =>
  handle(
    new Request(SITE + path, {
      method,
      headers: {
        Cookie: `${SESSION_COOKIE}=${person}`,
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        ...headers,
      },
      ...(body && { body: JSON.stringify(body) }),
    }),
  );
const settings = async (project = "shop"): Promise<ProjectSettings> =>
  (await as("olive", "GET", `/${project}/settings/data`)).json() as Promise<ProjectSettings>;
async function newKey(kind = "publish", project = "shop"): Promise<{ text: string; key: Key }> {
  const made = await as("olive", "POST", `/${project}/settings/keys`, {
    kind,
    name: `A ${kind} key`,
  });
  expect(made.status).toBe(201);
  return made.json() as Promise<{ text: string; key: Key }>;
}
const store = (key: string, project = "shop"): SiteStore =>
  new SiteStore({ address: `${SITE}/${project}/`, key, pauseMs: 1 });

describe("a key", () => {
  it("publishes to its project", async () => {
    const shop = store((await newKey()).text);
    const ref = sample("ref/valid/main");
    await shop.write("refs/main.json", ref);
    expect(files.all.get("shop/refs/main.json")?.content).toEqual(ref);
    expect(await shop.read("refs/main.json")).toEqual(ref);
    expect(await shop.read("index/main.json")).toBeUndefined();
    expect([await shop.has("refs/main.json"), await shop.has("index/main.json")]).toEqual([
      true,
      false,
    ]);
    expect(await shop.list("refs/")).toEqual(["refs/main.json"]);
  });

  it("is never kept or shown again", async () => {
    const { text } = await newKey();
    const secret = text.split("_").slice(2).join("_");
    expect(JSON.stringify([...documents.all])).not.toContain(secret);
    expect(JSON.stringify(await settings())).not.toMatch(new RegExp(`${secret}|hash`));
  });

  it("loses nothing when several update one file", async () => {
    const shop = store((await newKey()).text);
    const unstable = sample("unstable/valid/one");
    await files.replace("shop/refs/unstable.json", unstable);
    const before = await files.version("shop/refs/unstable.json");
    let made = 0;
    await Promise.all(
      Array.from({ length: 5 }, () =>
        shop.update("refs/unstable.json", async () => {
          made++;
          return unstable;
        }),
      ),
    );
    // Each was written on top of the one before.
    expect(Number(await files.version("shop/refs/unstable.json"))).toBe(Number(before) + 5);
    expect(made).toBeGreaterThanOrEqual(5);
  });

  it("for previews can't touch the main line", async () => {
    const shop = store((await newKey("preview")).text);
    const ref = sample("ref/valid/main");
    for (const path of [
      "refs/main.json",
      "refs/releases/v1.json",
      "refs/unstable.json",
      "index/main.json",
    ]) {
      await expect(shop.write(path, ref)).rejects.toThrow("is for previews, so it can't write");
    }
    const build = sample("build/valid/main");
    await expect(shop.write(`builds/abcdef0/${sha(build)}.json`, build)).rejects.toThrow(
      "previews",
    );
    await shop.write(`previews/abcdef0/${sha(build)}.json`, build);
    await shop.write("refs/pulls/7.json", ref);
    expect(await shop.has("refs/main.json")).toBe(true);
  });

  it("is of one project", async () => {
    const { text } = await newKey();
    await expect(store(text, "web").list("")).rejects.toThrow("is for shop, not for web");
    expect((await as("olive", "DELETE", `/web/settings/keys/${text.split("_")[1]}`)).status).toBe(
      404,
    );
  });

  it("is refused at once when it was retracted, and says so", async () => {
    const { text, key } = await newKey();
    const shop = store(text);
    await shop.list("");
    expect((await as("olive", "DELETE", `/shop/settings/keys/${key.id}`)).status).toBe(204);
    await expect(shop.list("")).rejects.toThrow(/The key "A publish key" was retracted on \d{4}-/);
    // For good, and it stays in the list.
    const [ended] = (await settings()).keys;
    expect(ended?.retracted).toBeDefined();
    await as("olive", "DELETE", `/shop/settings/keys/${key.id}`);
    expect((await settings()).keys[0]?.retracted).toBe(ended?.retracted);
    // Who only knows its name doesn't get to know that.
    const guess = `gfk_${key.id}_${"A".repeat(43)}`;
    await expect(store(guess).list("")).rejects.toThrow("This key isn't valid");
  });

  it("is refused when there is none, or it isn't one", async () => {
    const at = `${SITE}/_api/v1/shop/files`;
    const none = await fetch(at);
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ error: expect.stringContaining("This needs a key") });
    const { text } = await newKey();
    for (const wrong of [
      "Bearer x",
      `Bearer ${text}x`,
      `Bearer ${text.slice(0, -1)}`,
      "Basic abc",
    ]) {
      const response = await fetch(at, { headers: { Authorization: wrong } });
      expect([response.status, response.headers.get("Cache-Control")]).toEqual([
        401,
        "private, no-store",
      ]);
    }
    // Being signed in isn't having a key.
    expect((await as("olive", "GET", "/_api/v1/shop/files")).status).toBe(401);
  });

  it("remembers about when it was used", async () => {
    const { text } = await newKey();
    expect((await settings()).keys[0]?.used).toBeUndefined();
    await store(text).list("");
    expect((await settings()).keys[0]?.used).toMatch(/^\d{4}-/);
  });
});

describe("what comes in is checked", () => {
  const png = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.from("rest")]);

  it.each<[string, string, Uint8Array | string, string]>([
    [
      "another name than its content",
      `objects/${"a".repeat(64)}.png`,
      png,
      "isn't what its name says",
    ],
    ["a page called a picture", "png", "<script>", "is no PNG"],
    ["a page called a WebP", "webp", "<script>", "is no WebP"],
    ["no JSON", "refs/main.json", "{", "is not JSON"],
    ["another format", "refs/main.json", "{}", "doesn't follow the format"],
    ["a file nobody asked for", "index.html", "<script>", 'no file "index.html"'],
    ["a place of its own", "secrets/a.json", "{}", "no file"],
  ])("refuses %s", async (_, path, content, says) => {
    const body = typeof content === "string" ? bytes(content) : content;
    const at = path.includes(".") ? path : `objects/${sha(body)}.${path}`;
    await expect(store((await newKey()).text).write(at, body)).rejects.toThrow(says);
    expect(files.all.size).toBe(2);
  });

  it("refuses what is too large, and other methods and addresses", async () => {
    const { text } = await newKey();
    const shop = store(text);
    await expect(shop.write("refs/main.json", new Uint8Array(21 * 1024 * 1024))).rejects.toThrow(
      "20 MB",
    );
    const headers = { Authorization: `Bearer ${text}` };
    const at = `${SITE}/_api/v1/shop/files`;
    expect((await fetch(at, { method: "DELETE", headers })).status).toBe(405);
    expect((await fetch(`${at}/refs/main.json`, { method: "DELETE", headers })).status).toBe(405);
    expect((await fetch(`${SITE}/_api/v2/shop`, { headers })).status).toBe(404);
    const odd = { method: "PUT", headers, body: "{}" };
    expect((await fetch(`${at}/refs/main.json?version=x`, odd)).status).toBe(400);
    const ref = { ...odd, body: sample("ref/valid/main") as Uint8Array<ArrayBuffer> };
    expect((await fetch(`${at}/refs/main.json?version=x`, ref)).status).toBe(400);
  });

  it("writes a picture once", async () => {
    const shop = store((await newKey()).text);
    const path = `objects/${sha(png)}.png`;
    await shop.write(path, png);
    const version = await files.version(`shop/${path}`);
    await shop.write(path, png);
    expect(await files.version(`shop/${path}`)).toBe(version);
  });
});

describe("the settings of a project", () => {
  it("are only for an owner, on the page itself", async () => {
    expect((await as("ed", "GET", "/shop/")).status).toBe(200);
    for (const [method, path] of [
      ["GET", "/shop/settings"],
      ["GET", "/shop/settings/data"],
      ["POST", "/shop/settings/keys"],
      ["DELETE", "/shop/settings/people/ed@example.com"],
      ["POST", "/_projects"],
    ] as const) {
      expect((await as("ed", method, path)).status, path).toBe(403);
      expect((await as("nobody", method, path)).status, path).toBe(401);
    }
    // Another site that sends a form, or whatever else, with the session of an owner.
    const key = { kind: "publish", name: "x" };
    for (const headers of [{ "Sec-Fetch-Site": "cross-site" }, { "Content-Type": "text/plain" }]) {
      expect((await as("olive", "POST", "/shop/settings/keys", key, headers)).status).toBe(403);
      expect((await as("olive", "POST", "/_projects", { title: "X" }, headers)).status).toBe(403);
    }
    expect((await settings()).keys).toEqual([]);
    const page = await as("olive", "GET", "/shop/settings");
    expect([page.status, await page.text()]).toEqual([
      200,
      expect.stringContaining("Generate key"),
    ]);
    expect((await as("olive", "GET", "/none/settings")).status).toBe(404);
  });

  it("let someone see one project, and take that away, at once", async () => {
    const status = async (project: string) => (await as("kim", "GET", `/${project}/`)).status;
    expect(await status("shop")).toBe(401);
    const allow = { rule: " Kim@Example.com " };
    expect((await as("olive", "POST", "/shop/settings/people", allow)).status).toBe(204);
    expect([await status("shop"), await status("web")]).toEqual([200, 404]);
    const list = await (await as("kim", "GET", "/shop/data/index/projects.json")).json();
    expect(list).toEqual({ schema: 2, projects: [expect.objectContaining({ id: "shop" })] });
    expect((await as("kim", "GET", "/web/data/index/projects.json")).status).toBe(404);
    expect((await as("kim", "GET", "/")).headers.get("Location")).toBe("/shop/");

    await as("olive", "POST", "/web/settings/people", allow);
    await as("olive", "POST", "/web/settings/people", allow);
    expect(await status("web")).toBe(200);
    expect((await as("olive", "DELETE", "/shop/settings/people/kim%40example.com")).status).toBe(
      204,
    );
    expect([await status("shop"), await status("web")]).toEqual([404, 200]);
    await as("olive", "DELETE", "/web/settings/people/kim%40example.com");
    await as("olive", "DELETE", "/web/settings/people/kim%40example.com");
    expect(await status("web")).toBe(401);
  });

  it("let someone see every project", async () => {
    await as("olive", "POST", "/shop/settings/people", { rule: "kim@example.com" });
    const all = { rule: "kim@example.com", everywhere: true };
    await as("olive", "POST", "/shop/settings/people", all);
    expect((await as("kim", "GET", "/web/")).status).toBe(200);
    // Being about one as well is nothing new.
    await as("olive", "POST", "/web/settings/people", { rule: "kim@example.com" });
    expect(await settings("web")).toEqual({
      owners: ["olive@example.com"],
      people: [
        { rule: "ed@example.com", everywhere: true },
        { rule: "kim@example.com", everywhere: true },
      ],
      keys: [],
    });
    await as("olive", "DELETE", "/web/settings/people/kim@example.com");
    expect((await as("kim", "GET", "/shop/")).status).toBe(401);
  });

  it("say what is wrong", async () => {
    const said = async (path: string, body: object) => {
      const response = await as("olive", "POST", `/shop/settings/${path}`, body);
      return [response.status, ((await response.json()) as { error: string }).error];
    };
    expect(await said("people", { rule: "*" })).toEqual([
      400,
      expect.stringContaining("*@example.com"),
    ]);
    expect(await said("keys", { kind: "all", name: "x" })).toEqual([
      400,
      expect.stringContaining("one of"),
    ]);
    expect(await said("keys", { kind: "publish", name: " " })).toEqual([
      400,
      expect.stringContaining("name"),
    ]);
    expect(await said("other", {})).toEqual([404, "There is no such setting."]);
  });
});

it("an owner adds a project, which is there before anything is published", async () => {
  const add = async (title: unknown) => {
    const response = await as("olive", "POST", "/_projects", { title });
    return [response.status, await response.json()];
  };
  expect(await add(" Café  Tickets! ")).toEqual([201, { id: "cafe-tickets" }]);
  expect(await add("cafe tickets")).toEqual([409, { error: expect.stringContaining("already") }]);
  expect(await add("???")).toEqual([400, { error: expect.stringContaining("letters") }]);
  expect(await add("Counter")).toEqual([400, { error: expect.stringContaining("Ad blockers") }]);
  expect((await as("olive", "GET", "/_projects")).status).toBe(405);
  const home = await (await as("olive", "GET", "/")).text();
  expect(home).toContain("Café Tickets!");
  expect(home).toContain('href="/cafe-tickets/settings"');
  const { text } = await newKey("publish", "cafe-tickets");
  await store(text, "cafe-tickets").write("refs/main.json", sample("ref/valid/main"));
  expect(files.all.has("cafe-tickets/refs/main.json")).toBe(true);
});

it("doesn't say whether a project is there that someone may not see", async () => {
  await documents.create("access", "kim@example.com", { projects: ["shop"] });
  const page = async (path: string) => {
    const response = await as("kim", "GET", path, undefined, { Accept: "text/html" });
    return [response.status, await response.text()];
  };
  expect(await page("/web/")).toEqual(await page("/none/"));
  expect((await page("/web/"))[0]).toBe(404);
});
