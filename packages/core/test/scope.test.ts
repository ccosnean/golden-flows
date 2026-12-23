import { expect, it } from "vitest";
import { nextScope, readScope } from "../src/index.ts";

const described = (...lines: string[]): string =>
  ["Shows the total earlier.", "", "```flows", ...lines, "```", "", "Thanks!"].join("\n");

it("reads which flows may change, and why", () => {
  const read = readScope(
    described(
      "checkout/*: The cart says what delivery costs",
      "- `catalog/cart_empty` — A way back to the shop",
      "account",
      "*_offline - Kinder words: try again",
    ),
  );
  expect(read).toEqual({
    patterns: [
      { pattern: "checkout/*", reason: "The cart says what delivery costs" },
      { pattern: "catalog/cart_empty", reason: "A way back to the shop" },
      { pattern: "account/*" },
      { pattern: "*_offline", reason: "Kinder words: try again" },
    ],
    unread: [],
  });
});

it("tells nothing said from nothing allowed", () => {
  expect(readScope("Only words. `flows` are nice.")).toBeUndefined();
  expect(readScope(described())).toBeUndefined();
  expect(readScope(described("None"))).toEqual({ patterns: [], unread: [] });
  // As GitHub sends it.
  expect(readScope(described("cards/*").replaceAll("\n", "\r\n"))?.patterns).toHaveLength(1);
});

it("names lines it can't read instead of guessing", () => {
  expect(readScope(described("cards/*", "Everything in Checkout"))).toEqual({
    patterns: [{ pattern: "cards/*" }],
    unread: ["Everything in Checkout"],
  });
});

it("remembers what was said first", () => {
  const cards = { pattern: "cards/*" };
  const all = { pattern: "*" };
  const first = nextScope(undefined, { patterns: [cards], unread: [] });
  expect(first).toEqual({ now: [cards], first: [cards] });
  const later = nextScope(first && { scope: first }, { patterns: [all], unread: ["?"] });
  expect(later).toEqual({ now: [all], first: [cards], unread: ["?"] });
  // Taking the block away doesn't take back what it said.
  expect(nextScope(later && { scope: later }, undefined)).toBe(later);
});

it("knows when it was only said after a recording", () => {
  const said = { patterns: [{ pattern: "*" }], unread: [] };
  const late = nextScope({}, said);
  expect(late?.late).toBe(true);
  expect(nextScope(late && { scope: late }, said)?.late).toBe(true);
  expect(nextScope(undefined, undefined)).toBeUndefined();
});
