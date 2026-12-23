import { expect, it } from "vitest";
import { fits } from "../src/index.ts";

it.each([
  ["cards/*", "cards/block", true],
  ["cards/*", "cards_details/block", false],
  ["cards/block", "cards/block", true],
  ["cards/block", "cards/block_twice", false],
  ["production/*", "production/3.6.0+504/1", true],
  ["*", "", true],
  ["*_offline", "catalog/products_offline", true],
  ["a*b*c", "a-b-b-c", true],
  ["a*b*c", "a-c-b", false],
  // The two ends may not share a letter.
  ["ab*ba", "aba", false],
  // Nothing but the star is special.
  ["v1.0", "v100", false],
])("%s fits %s: %s", (pattern, name, expected) => {
  expect(fits(name, [pattern])).toBe(expected);
  expect(fits(name, ["nothing", pattern])).toBe(expected);
});
