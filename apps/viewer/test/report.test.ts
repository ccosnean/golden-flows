import type { FlowDifference, JudgedFlow, Report } from "@goldenflows/core";
import { expect, it } from "vitest";
import { expectedOf, notesOf, orderOf, sectionsOf, withoutRepeats } from "../src/report.ts";

const difference = (id: string, status: FlowDifference["status"] = "changed") =>
  ({ flow: { id }, status, variants: {} }) as unknown as FlowDifference;
const judged = (id: string, judgement: JudgedFlow["judgement"], sameAs?: string): JudgedFlow => ({
  id,
  title: id,
  status: "changed",
  judgement,
  ...(sameAs && { sameAs }),
  variants: ["phone"],
  steps: { screen: 1, action: 0, added: 0, removed: 0 },
});
const flows = [
  judged("home/a", "unexpected"),
  judged("home/b", "unexpected", "home/a"),
  judged("home/c", "unexpected", "home/a"),
  judged("cards/a", "expected"),
];
const report = { flows } as unknown as Report;
const differences = ["cards/a", "home/a", "home/b", "home/c"].map((id) => difference(id));
const ids = (some: readonly FlowDifference[]) => some.map(({ flow }) => flow.id);

it("puts changes under what was said about them, or what happened to them", () => {
  const titles = (made: ReturnType<typeof sectionsOf>) =>
    made.map((section) => [section.title, ids(section.differences)]);
  expect(titles(sectionsOf(differences, report))).toEqual([
    ["Not expected", ["home/a", "home/b", "home/c"]],
    ["Expected", ["cards/a"]],
  ]);
  const both = [difference("a/a", "removed"), difference("a/b", "new"), difference("a/c")];
  expect(titles(sectionsOf(both, undefined))).toEqual([
    ["Changed", ["a/c"]],
    ["New", ["a/b"]],
    ["Removed", ["a/a"]],
  ]);
});

it("shows a change once, and the others when asked", () => {
  const closed = withoutRepeats(differences, report, new Set());
  expect(ids(closed.shown)).toEqual(["cards/a", "home/a"]);
  expect([...closed.standsFor]).toEqual([["home/a", 2]]);
  const opened = withoutRepeats(differences, report, new Set(["home/a"]));
  expect(ids(opened.shown)).toEqual(["cards/a", "home/a", "home/b", "home/c"]);
});

it("shows a flow when the one that stands for it is filtered out", () => {
  const some = differences.filter(({ flow }) => flow.id !== "home/a");
  expect(ids(withoutRepeats(some, report, new Set()).shown)).toEqual([
    "cards/a",
    "home/b",
    "home/c",
  ]);
});

it("goes through each change once, and through the flow someone is at", () => {
  expect(orderOf(report, "cards/a")).toEqual(["home/a", "cards/a"]);
  expect(orderOf(report, "home/c")).toEqual(["home/a", "home/c", "cards/a"]);
});

it("says in a few words whether the details are worth opening", () => {
  const quiet = { flows, reduced: [], unchanged: [], blind: [] } as unknown as Report;
  expect(notesOf(quiet)).toEqual([]);
  const reduced: Report["reduced"] = [
    { what: "step_removed", flow: "home/a", step: "welcome" },
    { what: "step_removed", flow: "home/b", step: "welcome" },
    { what: "file_edited", file: "pubspec.yaml" },
  ];
  expect(notesOf({ ...quiet, reduced, unchanged: ["cards/b"] })).toEqual([
    "2 no longer checked",
    "1 setup file edited",
    "1 expected but unchanged",
  ]);
  const scope = { patterns: [], widened: [], unread: ["what?"] };
  expect(notesOf({ ...quiet, scope, blind: ["lib/home.dart"] })).toEqual([
    "screen code edited, nothing looks different",
    "part of the description could not be read",
  ]);
});

it("gives each reason once, apart from what was added later", () => {
  const patterns = [
    { pattern: "home/a", reason: "A new error" },
    { pattern: "cards/a" },
    { pattern: "home/b", reason: "A new error" },
    { pattern: "home/c", reason: "A new error" },
  ];
  expect(expectedOf({ patterns, widened: ["home/c"] })).toEqual({
    first: [
      { reason: "A new error", patterns: ["home/a", "home/b"] },
      { reason: undefined, patterns: ["cards/a"] },
    ],
    later: [{ reason: "A new error", patterns: ["home/c"] }],
  });
  expect(expectedOf(undefined)).toEqual({ first: [], later: [] });
});
