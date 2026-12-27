import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { BucketStore } from "../src/index.ts";
import { FakeBucket } from "./fake_bucket.ts";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const text = (content: Uint8Array | undefined): string => new TextDecoder().decode(content);

const bucket = new FakeBucket();
beforeAll(() => bucket.start());
afterAll(() => bucket.stop());
beforeEach(() => bucket.empty());

it("keeps a project in a folder of its own, and says what each file is", async () => {
  const store = bucket.store("gs://flows/shop/");
  bucket.put("other/refs/main.json", Buffer.from("not mine"));
  await store.write("refs/releases/production%2F1.json", bytes("{}"));
  await store.write("objects/a.png", bytes("png"));
  expect([...bucket.files].map(([name, { type }]) => [name, type])).toEqual([
    ["other/refs/main.json", undefined],
    ["shop/refs/releases/production%2F1.json", "application/json"],
    ["shop/objects/a.png", "image/png"],
  ]);
  expect(await store.list("")).toEqual(["objects/a.png", "refs/releases/production%2F1.json"]);
  expect(text(await store.read("refs/releases/production%2F1.json"))).toBe("{}");
  expect([...bucket.tokens]).toEqual(["Bearer a-token"]);
});

it("deletes a file, and doesn't mind when it is gone already", async () => {
  const store = bucket.store("gs://flows/shop");
  await store.write("refs/main.json", bytes("{}"));
  await store.remove("refs/main.json");
  await store.remove("refs/main.json");
  expect(bucket.files.size).toBe(0);
});

it("can be a whole bucket", async () => {
  const store = bucket.store("gs://flows");
  await store.write("refs/main.json", bytes("{}"));
  expect([...bucket.files.keys()]).toEqual(["refs/main.json"]);
  await bucket.store("gs://flows/shop").write("refs/main.json", bytes("{}"));
  expect(await store.folders()).toEqual(["refs", "shop"]);
  expect(await bucket.store("gs://flows/shop").folders()).toEqual(["refs"]);
});

it("tries again when the other side is busy or the line breaks", async () => {
  const store = bucket.store("gs://flows/shop");
  bucket.next.push(503, "break", 429);
  await store.write("refs/main.json", bytes("one"));
  expect(bucket.requests).toBe(4);
  expect(text(await store.read("refs/main.json"))).toBe("one");
});

it("gives up in the end, and says what is wrong", async () => {
  const store = bucket.store("gs://flows/shop");
  bucket.next.push(503, 503, 503, 503, 503);
  await expect(store.has("refs/main.json")).rejects.toThrow("gs://flows/shop: it answered 503.");
  expect(bucket.requests).toBe(5);
  bucket.next.push("break", "break", "break", "break", "break");
  await expect(store.read("refs/main.json")).rejects.toThrow("it can't be reached");
});

it("doesn't try again what can't get better", async () => {
  const store = bucket.store("gs://flows/shop");
  bucket.next.push(401);
  await expect(store.read("refs/main.json")).rejects.toThrow("Get a new one");
  bucket.next.push(403);
  await expect(store.write("refs/main.json", bytes(""))).rejects.toThrow("Storage Object User");
  await expect(bucket.store("gs://elsewhere").list("")).rejects.toThrow("no such bucket");
  expect(bucket.requests).toBe(3);
});

it("loses nothing when many update one file", async () => {
  const names = Array.from({ length: 12 }, (_, index) => `refs/pulls/${index + 10}.json`);
  await Promise.all(
    names.map(async (name) => {
      const store = bucket.store("gs://flows/shop");
      await store.write(name, bytes("{}"));
      await store.update("index/pulls.json", async () =>
        bytes((await store.list("refs/pulls/")).join("\n")),
      );
    }),
  );
  const list = bucket.files.get("shop/index/pulls.json");
  expect(list?.content.toString().split("\n")).toEqual(names);
});

it("writes nothing when an update has no result", async () => {
  await bucket.store("gs://flows/shop").update("index/main.json", async () => undefined);
  expect(bucket.files.size).toBe(0);
});

it.each(["gs://", "gs://A", "https://flows", "gs://flows/../other", "gs://flows/a b"])(
  "refuses the address %j",
  (address) => {
    expect(() => new BucketStore({ address, token: async () => "" })).toThrow(
      /not a (bucket|path)/,
    );
  },
);
