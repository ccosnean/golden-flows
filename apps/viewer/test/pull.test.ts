import { expect, it } from "vitest";
import { lineParam, pullOf, statusIn } from "../src/pull.ts";

const flow = (...versions: number[][]) => ({
  variants: Object.fromEntries(
    versions.map((all, at) => [
      `${at}`,
      { versions: all, steps: 1, cover: [], problems: 0, document: "", history: "" },
    ]),
  ),
});

it("reads the pull request in an address, and nothing else", () => {
  expect(pullOf("pull-18")).toBe(18);
  for (const line of ["main", "pull-0", "pull-", "pull-1x", "pulls"]) {
    expect(pullOf(line)).toBeUndefined();
  }
  expect(lineParam(18)).toEqual({ line: "pull-18" });
  // Said out loud, because a link keeps the line it doesn't mention.
  expect(lineParam(undefined)).toEqual({ line: undefined });
});

it("says what a pull request did to a flow", () => {
  const line = "pull-18";
  expect(statusIn({ line }, flow([0, 1], [0]))).toBe("changed");
  expect(statusIn({ line }, flow([1], [1]))).toBe("new");
  // It was there before in another variant, so the flow isn't new.
  expect(statusIn({ line }, flow([0], [1]))).toBe("changed");
  expect(statusIn({ line }, flow([0], [0]))).toBeUndefined();
  expect(statusIn({ line }, { ...flow([0]), removed: true })).toBe("removed");
  expect(statusIn({ line: "main" }, flow([0, 1]))).toBeUndefined();
});
