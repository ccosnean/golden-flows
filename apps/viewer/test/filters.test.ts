import type { FlowSummary, Search } from "@golden-flows/core";
import { describe, expect, it } from "vitest";
import { listOf, parseQuery, textOf, writeQuery } from "../src/address.ts";
import {
  Catalog,
  type Filters,
  filtersFrom,
  labelOf,
  noFilters,
  pickCount,
  queryOf,
  toggle,
  withoutLast,
} from "../src/filters.ts";
import { dateOf, flagText, plural, sentence } from "../src/format.ts";
import { hitsIn, splitAt, termsOf } from "../src/search.ts";

function flow(id: string, more: Partial<FlowSummary> = {}, problems = 0): FlowSummary {
  const summary = { document: "", history: "", versions: [0], steps: 1, problems, cover: [""] };
  return { id, title: id, kind: "happy", variants: { phone: summary }, ...more };
}

const flows = [
  flow("account/sign_in", {
    title: "Sign in",
    tags: ["otp", "pin"],
    conditions: { account: "new" },
  }),
  flow("account/wrong_code", { kind: "unhappy", tags: ["otp"] }, 1),
  flow("cards/freeze", { flags: { new_cards: true, layout: "compact" }, tags: ["pin"] }),
  flow("cards/old", { removed: true }),
];
const words: Search = {
  schema: 2,
  flows: {
    "account/sign_in": {
      entry: "Open the app",
      steps: [
        { name: "empty_form", action: "Tap “Continue”", note: "Continue is off" },
        { name: "home", problem: "The name is cut" },
      ],
    },
  },
};
const catalog = new Catalog(flows, words);
const found = (filters: Partial<Filters>): string[] =>
  catalog.find({ ...noFilters, ...filters }).map((one) => one.id);
const options = (filters: Partial<Filters>, facet: Parameters<Catalog["options"]>[1]): string[] =>
  catalog
    .options({ ...noFilters, ...filters }, facet)
    .map(({ value, count }) => `${value} ${count}`);

describe("filters", () => {
  it("leaves out removed flows until asked", () => {
    expect(found({})).toHaveLength(3);
    expect(found({ removed: true })).toHaveLength(4);
  });

  it("matches any pick of a facet and every facet", () => {
    expect(found({ feature: ["account", "cards"], kind: ["happy"] })).toEqual([
      "account/sign_in",
      "cards/freeze",
    ]);
    expect(found({ issue: ["yes"] })).toEqual(["account/wrong_code"]);
    expect(found({ flag: ["layout compact"] })).toEqual(["cards/freeze"]);
    expect(found({ condition: ["account: new"] })).toEqual(["account/sign_in"]);
  });

  it("can need every picked tag", () => {
    expect(found({ tag: ["otp", "pin"] })).toHaveLength(3);
    expect(found({ tag: ["otp", "pin"], tagmode: "all" })).toEqual(["account/sign_in"]);
  });

  it("counts what each option would leave, and keeps those that leave nothing", () => {
    expect(options({ feature: ["cards"] }, "tag")).toEqual(["otp 0", "pin 1"]);
    // Another feature widens the list, so the picked one doesn't count.
    expect(options({ feature: ["cards"] }, "feature")).toEqual(["account 2", "cards 1"]);
    expect(options({ tag: ["otp"], tagmode: "all" }, "tag")).toEqual(["otp 2", "pin 1"]);
  });

  it("searches everything about a flow", () => {
    for (const q of ["sign", "CONTINUE", '"name is cut"', "open app", "account: new", "#otp"]) {
      const expected = q === "#otp" ? [] : ["account/sign_in"];
      expect(found({ q }), q).toEqual(expected);
    }
    expect(found({ q: "new_cards" })).toEqual(["cards/freeze"]);
    expect(new Catalog(flows).find({ ...noFilters, q: "continue" })).toEqual([]);
  });

  it("travels in the address", () => {
    const filters = filtersFrom(
      parseQuery("q=a+b&tag=otp&tag=pin&tagmode=all&removed=yes&condition=account:+x,y"),
    );
    expect(filters).toMatchObject({ q: "a b", tag: ["otp", "pin"], tagmode: "all", removed: true });
    expect(filters.condition).toEqual(["account: x,y"]);
    expect(filtersFrom(parseQuery(writeQuery(queryOf(filters)).slice(1)))).toEqual(filters);
    expect(writeQuery(queryOf(noFilters))).toBe("");
    expect(pickCount(filters)).toBe(3);
    expect(toggle(toggle(noFilters, "tag", "x"), "tag", "x")).toEqual(noFilters);
  });

  it("takes the last pick away, one at a time", () => {
    const picked = toggle(toggle(toggle(noFilters, "kind", "happy"), "tag", "a"), "tag", "b");
    expect(withoutLast(picked)).toMatchObject({ kind: ["happy"], tag: ["a"] });
    expect(withoutLast(withoutLast(withoutLast(picked)))).toEqual(noFilters);
    expect(withoutLast(noFilters)).toEqual(noFilters);
  });

  it("ignores what an address can't mean", () => {
    expect(listOf([1, "", "a", undefined])).toEqual(["a"]);
    expect(textOf(undefined)).toBe("");
  });

  it("names options for people", () => {
    expect(labelOf("kind", "unhappy")).toBe("Error path");
    expect(labelOf("kind", "odd")).toBe("odd");
    expect(labelOf("issue", "yes")).toBe("Has a known issue");
    expect(labelOf("feature", "add_card")).toBe("Add card");
    expect(labelOf("tag", "otp")).toBe("#otp");
    expect(labelOf("flag", "layout compact")).toBe("layout compact");
  });
});

describe("search", () => {
  it("keeps quoted words together", () => {
    expect(termsOf('Pay "Card declined"  now')).toEqual(["pay", "card declined", "now"]);
  });

  it("shows where the words were found", () => {
    const sign = words.flows["account/sign_in"];
    expect(hitsIn(sign, ["continue"])).toEqual([{ number: 1, text: "Tap “Continue”" }]);
    expect(hitsIn(sign, ["cut", "open"])).toEqual([
      { number: 2, text: "The name is cut" },
      { text: "Open the app" },
    ]);
    expect(hitsIn(sign, [])).toEqual([]);
    expect(hitsIn(undefined, ["x"])).toEqual([]);
  });

  it("cuts a text around what was found, and takes symbols as they are", () => {
    expect(splitAt("Pay € 5 (now)", ["pay", "(now)"])).toEqual(["", "Pay", " € 5 ", "(now)", ""]);
    expect(splitAt("Pay", [""])).toEqual(["Pay"]);
  });
});

it("writes names, counts and dates", () => {
  expect(sentence("payment_declined")).toBe("Payment declined");
  expect([plural(1, "flow"), plural(1200, "flow")]).toEqual(["1 flow", "1,200 flows"]);
  expect(dateOf("2026-12-14T13:55:00Z")).toBe("14 Dec 2026");
  expect([flagText(true), flagText(false), flagText("compact")]).toEqual(["on", "off", "compact"]);
});
