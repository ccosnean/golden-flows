import { afterEach, expect, it, vi } from "vitest";
import { SiteStore } from "../src/index.ts";

// What the site does with it is tested where the site is.
afterEach(() => vi.unstubAllGlobals());

const store = new SiteStore({ address: "https://flows.example/shop/", key: "gfk_a", pauseMs: 1 });

function answers(...all: (() => Response)[]) {
  const asked = vi.fn(async (_: string, __?: RequestInit) =>
    (all.shift() ?? (() => new Response()))(),
  );
  vi.stubGlobal("fetch", asked);
  return asked;
}

it("asks the API of its project, with the key", async () => {
  const asked = answers(
    () => new Response("{}"),
    () => new Response(null, { status: 404 }),
    () => Response.json({ files: ["refs/main.json"] }),
    () => Response.json({ version: "3" }),
    () => Response.json({ version: "0" }),
    () => new Response(null, { status: 204 }),
  );
  expect(new TextDecoder().decode(await store.read("refs/main.json"))).toBe("{}");
  expect(await store.read("refs/main.json")).toBeUndefined();
  expect(await store.list("refs/")).toEqual(["refs/main.json"]);
  expect(await store.has("refs/main.json")).toBe(true);
  expect(await store.has("refs/main.json")).toBe(false);
  await store.write("refs/releases/a%2Fb.json", new Uint8Array(2));
  const root = "https://flows.example/_api/v1/shop/files";
  expect(asked.mock.calls.map(([url]) => url)).toEqual([
    `${root}/refs/main.json`,
    `${root}/refs/main.json`,
    `${root}?prefix=refs%2F`,
    `${root}/refs/main.json?about`,
    `${root}/refs/main.json?about`,
    `${root}/refs/releases/a%252Fb.json`,
  ]);
  expect(asked.mock.calls[5]?.[1]).toMatchObject({
    method: "PUT",
    headers: { Authorization: "Bearer gfk_a", "Content-Type": "application/json" },
  });
});

it("makes an update again when someone else was faster", async () => {
  const asked = answers(
    () => Response.json({ version: "3" }),
    () => new Response(null, { status: 412 }),
    () => Response.json({ version: "4" }),
    () => new Response(null, { status: 204 }),
  );
  const make = vi.fn(async () => new Uint8Array(1));
  await store.update("index/main.json", make);
  expect(make).toHaveBeenCalledTimes(2);
  expect(asked.mock.calls.map(([url]) => url.split("?")[1])).toEqual([
    "about",
    "version=3",
    "about",
    "version=4",
  ]);
});

it("says what the site says is wrong, and tries again only when that can help", async () => {
  const refused = answers(() =>
    Response.json({ error: "This key was retracted." }, { status: 401 }),
  );
  await expect(store.list("")).rejects.toThrow(
    "https://flows.example/shop: This key was retracted.",
  );
  expect(refused).toHaveBeenCalledTimes(1);
  answers(() => new Response("<html>", { status: 404 }));
  await expect(store.list("")).rejects.toThrow("there is no Golden Flows site here");
  answers(() => new Response("<html>", { status: 418 }));
  await expect(store.list("")).rejects.toThrow("it answered 418.");
  answers(
    () => new Response("busy", { status: 503 }),
    () => Response.json({ files: [] }),
  );
  expect(await store.list("")).toEqual([]);
});

it.each([
  ["flows.example/shop", "is not a project on a site"],
  ["https://flows.example", "is not a project on a site"],
  ["https://flows.example/shop/data", "is not a project on a site"],
  ["http://flows.example/shop", "has to start with https://"],
])("refuses the address %s", (address, says) => {
  expect(() => new SiteStore({ address, key: "k" })).toThrow(says);
});
