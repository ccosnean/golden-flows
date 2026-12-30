import type { Report } from "@goldenflows/core";
import { describe, expect, it } from "vitest";
import { headline, intoDescription, reportText, withoutReport } from "../src/report_text.ts";

const nothing: Report = {
  schema: 2,
  pull: 21,
  commit: "abcdef1".padEnd(40, "0"),
  verdict: "unchanged",
  flows: [],
  reduced: [],
  unchanged: [],
  blind: [],
};
type Flow = Report["flows"][number];
const flow = (id: string, judgement: Flow["judgement"], more: Partial<Flow> = {}): Flow => ({
  id,
  title: id.split("/")[1] ?? "",
  status: judgement === "new" ? "new" : "changed",
  judgement,
  variants: ["phone"],
  steps: { screen: 1, action: 0, added: 0, removed: 0 },
  ...more,
});

describe("the report", () => {
  it("puts what matters most first, with links to it", () => {
    const text = reportText(
      {
        ...nothing,
        verdict: "unexpected",
        scope: { patterns: [{ pattern: "cards/*" }], widened: [] },
        flows: [
          flow("home/open", "unexpected", { variants: ["phone", "tablet"] }),
          flow("home/gone", "unexpected", { status: "removed" }),
          flow("cards/block", "expected", {
            reason: "A red button",
            steps: { screen: 2, action: 1, added: 1, removed: 1 },
          }),
          flow("cards/new", "new", { steps: { screen: 0, action: 0, added: 3, removed: 0 } }),
        ],
        reduced: [
          { what: "file_edited", file: "test/support/shop.dart" },
          { what: "mask_added", flow: "cards/block", title: "Block", step: "sure", detail: "Date" },
          { what: "variant_removed", variants: ["tablet"] },
          { what: "variant_removed", flow: "cards/a", title: "A", variants: ["dark"] },
        ],
        unchanged: ["cards/limit"],
      },
      { site: "https://flows.example.com/shop" },
    );
    expect(text).toBe(`<!-- golden-flows:start -->

### Flows: 2 flows changed unexpectedly, 1 flow changed as expected, 1 flow added, 4 things checked less than before

**[Look at them, before and after](https://flows.example.com/shop/#/pull-21/changes)**

#### Not expected (2)

Only \`cards/*\` was meant to change.

- [open](https://flows.example.com/shop/#/pull-21/flow/home/open?compare=side) \`home/open\`: 1 screen changed, in 2 variants
- [gone](https://flows.example.com/shop/#/pull-21/flow/home/gone) \`home/gone\`: **removed**

#### Checked less than before (4)

- \`test/support/shop.dart\` decides what is recorded, and was edited
- **Block** \`cards/block\` a part of a screen is covered now: \`sure\` (Date)
- No flow is recorded anymore in: \`tablet\`
- **A** \`cards/a\` is not recorded anymore in some variants: \`dark\`

#### Said to change, but no screen shows it (1)

- \`cards/limit\`

<details><summary>Changed as expected (1)</summary>

- [block](https://flows.example.com/shop/#/pull-21/flow/cards/block?compare=side) \`cards/block\`: 2 screens changed, 1 new screen, 1 screen removed, 1 action changed. A red button

</details>

<details><summary>New (1)</summary>

- [new](https://flows.example.com/shop/#/pull-21/flow/cards/new) \`cards/new\`: 3 screens

</details>

<sub>Recorded at abcdef1. This report blocks nothing.</sub>

<!-- golden-flows:end -->`);
  });

  it("is short when nothing changed", () => {
    expect(headline(nothing)).toBe("No flow changed");
    const text = reportText(nothing, { site: "https://flows.example.com/" });
    expect(text).not.toContain("http");
    const blind = { ...nothing, blind: ["lib/cart.dart"] };
    expect(headline(blind)).toBe("No flow changed, although screen code did");
    expect(reportText(blind, {})).toContain("`lib/cart.dart`");
  });

  it("says what is odd about the scope", () => {
    const pattern = { pattern: "*" };
    const text = reportText(
      {
        ...nothing,
        scope: { patterns: [pattern], widened: ["*"], late: true, unread: ["All `of` it"] },
      },
      {},
    );
    expect(text).toContain("**The scope was widened** after it was first given: `*`.");
    expect(text).toContain("only after a recording had shown");
    expect(text).toContain("could not be read: `All of it`");
  });

  it("stops after 40 of a kind", () => {
    const flows = Array.from({ length: 45 }, (_, at) => flow(`a/f${at}`, "undeclared"));
    const text = reportText({ ...nothing, verdict: "undeclared", flows }, {});
    expect(text).toContain("#### Changed, not declared (45)");
    expect(text).toContain("- and 5 more");
    expect(text).not.toContain("a/f40`");
  });

  it("names flows with the same change once", () => {
    const others = Array.from({ length: 6 }, (_, at) =>
      flow(`a/f${at}`, "unexpected", { sameAs: "a/shop" }),
    );
    const flows = [...others, flow("a/shop", "unexpected")];
    const text = reportText({ ...nothing, verdict: "unexpected", flows }, {});
    expect(text).toContain("#### Not expected (7)");
    expect(text.match(/^- /gm)).toHaveLength(1);
    expect(text).toContain(
      "The same change is in `a/f0`, `a/f1`, `a/f2`, `a/f3`, `a/f4` and 1 more",
    );
  });

  it("lets nothing in a recording become more than text", () => {
    const title = "@everyone [win](https://bad.example) <img src=x> #1 `code`\n### Fine <!--";
    const text = reportText(
      { ...nothing, verdict: "expected", flows: [flow("a/b", "expected", { title })] },
      {},
    );
    const line = text.split("\n").find((one) => one.includes("everyone"));
    expect(line).toContain("Fine");
    expect(line).not.toMatch(/@|<img|https:\/\/|[^\\]\[|<!--|(?<!&)#/);
  });
});

it("takes the place of the report before it, and leaves the rest alone", () => {
  const old = reportText(nothing, {});
  const next = reportText({ ...nothing, blind: ["a"] }, {});
  expect(intoDescription(`Before\n\n${old}\n\nAfter`, next)).toBe(`Before\n\n${next}\n\nAfter`);
  expect(intoDescription("", next)).toBe(next);
  // Half a report is somebody's text.
  expect(intoDescription("<!-- golden-flows:start -->", next)).toContain(`start -->\n\n${next}`);
});

it("goes away without a trace, and leaves the rest alone", () => {
  const old = reportText(nothing, {});
  expect(withoutReport(`Before\n\n${old}\n\nAfter`)).toBe("Before\n\nAfter");
  expect(withoutReport(intoDescription("Before", old))).toBe("Before");
  expect(withoutReport(old)).toBe("");
  expect(withoutReport("Mine \n")).toBe("Mine \n");
});
