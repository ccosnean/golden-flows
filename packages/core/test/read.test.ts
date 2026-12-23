import { describe, expect, it } from "vitest";
import { flowId, formatProblem, readBundle, readFlow } from "../src/index.ts";

const problemsOf = (document: unknown): string[] => {
  const result = readFlow(document);
  return result.ok ? [] : result.problems.map(formatProblem);
};

describe("readFlow", () => {
  it("does not change the document it is given", () => {
    const old = { flow: "list", title: "List", steps: [{ name: "a", golden: "1.png", next: [] }] };
    const before = structuredClone(old);
    readFlow(old, { feature: "orders" });
    expect(old).toEqual(before);
  });

  it("names what is wrong with an old flow it can't upgrade", () => {
    expect(problemsOf({ schema: 1, feature: "a", name: "b", title: "c", kind: "happy" })).toEqual([
      "$: steps is missing",
    ]);
    expect(
      problemsOf({
        ...{ schema: 1, feature: "a", name: "b", title: "c", kind: "happy" },
        steps: [
          "x",
          { name: "y", image: "y.png", actions: "Tap" },
          { name: "z", image: "z.png", actions: [1] },
        ],
      }),
    ).toEqual([
      "$.steps[0]: must be an object",
      "$.steps[1].actions: is not part of the format",
      "$.steps[2].actions: is not part of the format",
    ]);
  });

  it("needs the feature of a flow that doesn't say it", () => {
    const old = { flow: "list", title: "List", steps: [{ name: "a", golden: "1.png" }] };
    expect(problemsOf(old)).toEqual(["$: feature is missing"]);
  });

  it("allows a hotspot at the edge to be off by rounding", () => {
    const at = (width: number) => ({
      ...{ schema: 2, feature: "a", name: "b", title: "c", kind: "happy" },
      steps: [
        {
          name: "x",
          image: "x.png",
          action: { text: "Tap", hotspot: { x: 0.5, y: 0, width, height: 1 } },
        },
        { name: "y", image: "y.png" },
      ],
    });
    expect(problemsOf(at(0.5001))).toEqual([]);
    expect(problemsOf(at(0.501))).toHaveLength(1);
  });
});

it("readBundle refuses something that isn't an object", () => {
  expect(readBundle("bundle")).toEqual({
    ok: false,
    problems: [{ path: "$", message: "must be an object" }],
  });
});

it("flowId is the flow's address", () => {
  expect(flowId({ feature: "cart", name: "pay" })).toBe("cart/pay");
});
