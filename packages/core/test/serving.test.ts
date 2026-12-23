import { describe, expect, it } from "vitest";
import { contentType, isForever, isReadable } from "../src/serving.ts";

const hash = "0123456789abcdef".repeat(4);

describe("what a browser may read of a store", () => {
  it.each([
    `objects/${hash}.json`,
    `objects/${hash}.png`,
    `objects/${hash}.webp`,
    "index/main.json",
    "index/pull-18.json",
  ])("%s", (path) => {
    expect(isReadable(path)).toBe(true);
  });

  it.each([
    "builds/0123456.json",
    "refs/main.json",
    "refs/releases/v1.json",
    "index/../refs/main.json",
    "index/%2e%2e/refs/main.json",
    `objects/${hash}.html`,
    `objects/${hash}.png.html`,
    `objects/${hash.toUpperCase()}.png`,
    `objects/${hash.slice(1)}.png`,
    `/objects/${hash}.png`,
    `other/objects/${hash}.png`,
    `objects/${hash}.png\n`,
    "",
  ])("but not %j", (path) => {
    expect(isReadable(path)).toBe(false);
  });
});

it("lets a browser keep only what never changes", () => {
  expect([`objects/${hash}.png`, "assets/index-1a2b.js"].map(isForever)).toEqual([true, true]);
  expect(["index/main.json", "index.html", "other/assets/a.js"].map(isForever)).toEqual([
    false,
    false,
    false,
  ]);
});

it("names the type of a file, and calls nothing it doesn't know a page", () => {
  expect(contentType("index.html")).toBe("text/html; charset=utf-8");
  expect(contentType("a.b/picture.webp")).toBe("image/webp");
  expect(["file.exe", "file", "toString"].map(contentType)).toEqual(
    Array(3).fill("application/octet-stream"),
  );
});
