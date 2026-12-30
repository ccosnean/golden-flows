import { beforeEach, describe, expect, it } from "vitest";
import {
  type Build,
  type Case,
  changesBetween,
  type Flow,
  isTold,
  isWorthShowing,
  judge,
  makeLine,
  nextScope,
  type Report,
  readHistory,
  readReport,
  readScope,
} from "../src/index.ts";
import { Documents, flow, sha, step, twoScreens } from "./made_up.ts";

let documents: Documents;
beforeEach(() => {
  documents = new Documents();
});

const at = (feature: string, name: string, look: string, more: Partial<Flow> = {}): Flow =>
  flow([step("first", look), step("last", "end")], { feature, name, title: name, ...more });

type Told = Partial<Pick<Case, "files" | "settings" | "unstable">> & {
  readonly scope?: string;
  readonly before?: Partial<Build>;
  readonly after?: Partial<Build> & { complete?: boolean };
};

/** The report of a pull request that turns some flows into others. */
async function report(before: Flow[], after: Flow[], told: Told = {}): Promise<Report> {
  const base = documents.build("a", [], before, told.before);
  const head = documents.build("b", ["a"], after, told.after);
  let count = 0;
  const line = makeLine({
    project: { id: "shop", title: "Shop" },
    line: "pull-7",
    builds: [base, head],
    document: documents.get,
    sha256: () => sha(`computed ${count++}`),
  });
  const differences = await changesBetween(line.index, 0, 1, async (id) => {
    const history = readHistory(JSON.parse(line.documents.get(id) ?? "null"));
    if (!history.ok) throw new Error("not a history");
    return history.value;
  });
  const read =
    told.scope === undefined ? undefined : readScope(`\`\`\`flows\n${told.scope}\n\`\`\``);
  const made = judge({
    pull: 7,
    before: base.build,
    after: head.build,
    differences,
    document: documents.get,
    scope: nextScope(undefined, read),
    files: told.files ?? [],
    settings: told.settings ?? {},
    ...(told.unstable && { unstable: told.unstable }),
  });
  expect(readReport(JSON.parse(JSON.stringify(made)))).toEqual({ ok: true, value: made });
  return made;
}

const judged = ({ flows }: Report) => flows.map(({ id, judgement }) => [id, judgement]);

describe("what it said it would change", () => {
  const before = [at("cards", "block", "blue"), at("home", "open", "blue")];
  const after = [at("cards", "block", "green"), at("home", "open", "green")];

  it("puts what it didn't name first", async () => {
    const made = await report(before, after, { scope: "cards/*: A green button" });
    expect(made.verdict).toBe("unexpected");
    expect(judged(made)).toEqual([
      ["home/open", "unexpected"],
      ["cards/block", "expected"],
    ]);
    expect(made.flows[1]).toMatchObject({
      reason: "A green button",
      variants: ["phone"],
      steps: { screen: 1, action: 0, added: 0, removed: 0 },
    });
  });

  it("calls nothing expected when it didn't say", async () => {
    const made = await report(before, after);
    expect(made.verdict).toBe("undeclared");
    expect(made.scope).toBeUndefined();
    expect(made.flows.every(({ judgement }) => judgement === "undeclared")).toBe(true);
  });

  it("expects nothing of a change that said none", async () => {
    expect((await report(before, after, { scope: "none" })).verdict).toBe("unexpected");
    expect((await report(before, before, { scope: "none" })).verdict).toBe("unchanged");
  });

  it("names what it said would change and didn't", async () => {
    const [cards = before[0], home = before[1]] = after;
    const made = await report(before, [cards as Flow, before[1] as Flow], {
      scope: "cards/*\nhome/open",
    });
    expect(home).toBeDefined();
    expect(made).toMatchObject({ verdict: "expected", unchanged: ["home/open"] });
  });

  it("holds nothing against a new flow", async () => {
    const made = await report(before, [...before, at("home", "new", "red")], { scope: "none" });
    expect(made.verdict).toBe("expected");
    expect(judged(made)).toEqual([["home/new", "new"]]);
  });

  it("says when the scope grew", () => {
    const first = nextScope(undefined, readScope("```flows\ncards/*\n```"));
    const wider = readScope("```flows\ncards/block\nhome/*\n```");
    const scope = nextScope(first && { scope: first }, wider);
    const { build } = documents.build("a", [], before);
    const same = { pull: 7, before: build, after: build, differences: [], files: [], settings: {} };
    expect(judge({ ...same, document: documents.get, scope }).scope?.widened).toEqual(["home/*"]);
  });
});

it("shows a change once that many flows have", async () => {
  const cart = (name: string, look: string, more: string[] = []): Flow =>
    flow([step("cart", look), ...more.map((one, index) => step(`more_${index}`, one))], {
      feature: "cart",
      name,
      title: name,
    });
  const before = [
    cart("a_part", "blue"),
    cart("both", "blue", ["red"]),
    cart("else", "blue"),
    cart("other", "white"),
  ];
  const after = [
    cart("a_part", "green"),
    cart("both", "green", ["pink"]),
    { ...cart("else", "green"), title: "Something else" },
    cart("other", "black"),
  ];
  const same = ({ flows }: Report) =>
    Object.fromEntries(flows.map(({ id, sameAs }) => [id, sameAs]));
  expect(same(await report(before, after))).toEqual({
    "cart/a_part": "cart/both",
    "cart/both": undefined,
    // Its title changed as well.
    "cart/else": undefined,
    "cart/other": undefined,
  });
  // One that was expected doesn't stand for one that wasn't.
  expect(same(await report(before, after, { scope: "cart/both" }))["cart/a_part"]).toBeUndefined();
});

describe("what is checked less than before", () => {
  const cards = at("cards", "block", "blue");
  const home = at("home", "open", "blue");
  const reduced = (made: Report) => {
    expect(made.verdict).toBe("reduced");
    return made.reduced;
  };

  it("a flow that was deleted, also when it was allowed to change", async () => {
    const made = await report([cards, home], [home], { scope: "cards/*" });
    expect(reduced(made)).toEqual([
      { what: "flow_removed", flow: "cards/block", title: "block", variants: ["phone"] },
    ]);
  });

  it("names a deleted flow once when it wasn't allowed to change", async () => {
    const made = await report([cards, home], [home], { scope: "home/*" });
    expect(made).toMatchObject({ verdict: "unexpected", reduced: [] });
    expect(made.flows[0]).toMatchObject({ id: "cards/block", status: "removed" });
  });

  it("a flow that didn't run, or a shard that is missing", async () => {
    const made = await report([cards, home], [home], { after: { complete: false } });
    expect(reduced(made)).toMatchObject([{ what: "not_run", flow: "cards/block" }]);
    expect(made.flows).toEqual([]);
  });

  it("a new flow that failed, without blaming the scope or the flows for it", async () => {
    const made = await report([cards], [cards], {
      scope: "cards/failed: It says why",
      files: ["lib/cards.dart"],
      after: { complete: false },
    });
    expect(made).toMatchObject({ verdict: "reduced", flows: [], unchanged: [], blind: [] });
    expect(made.reduced).toEqual([{ what: "not_run", variants: ["phone"] }]);
  });

  it("a screen that is gone", async () => {
    const short = { ...cards, steps: cards.steps.slice(1) };
    const made = await report([cards], [short], { scope: "*" });
    expect(reduced(made)).toMatchObject([{ what: "step_removed", step: "first" }]);
  });

  it("a part of a screen that was covered, but not one that was covered before", async () => {
    const covered = (...areas: number[]): Flow => ({
      ...cards,
      steps: cards.steps.map((one, index) =>
        index > 0 || areas.length === 0
          ? one
          : {
              ...one,
              masks: areas.map((x) => ({
                area: { x, y: 0, width: 0.2, height: 0.1 },
                reason: `At ${x}`,
              })),
            },
      ),
    });
    expect(reduced(await report([covered()], [covered(0.1)]))).toMatchObject([
      { what: "mask_added", step: "first", detail: "At 0.1" },
    ]);
    expect(reduced(await report([covered(0.1)], [covered(0.1, 0.6)]))).toMatchObject([
      { detail: "At 0.6" },
    ]);
    expect((await report([covered(0.1, 0.6)], [covered(0.1)])).verdict).toBe("unchanged");
  });

  it("a known issue that was taken back while the screen looks the same", async () => {
    const problem = { text: "The total is cut off" };
    const known = (look: string, has: boolean): Flow => ({
      ...cards,
      steps: [{ ...step("first", look), ...(has && { problem }) }, step("last", "end")],
    });
    const hidden = await report([known("blue", true)], [known("blue", false)]);
    expect(reduced(hidden)).toMatchObject([
      { what: "problem_removed", step: "first", detail: "The total is cut off" },
    ]);
    const solved = await report([known("blue", true)], [known("green", false)], { scope: "*" });
    expect(solved.verdict).toBe("expected");
  });

  it("a variant that is no longer recorded, once and not for each flow", async () => {
    const both = (one: Flow) => ({
      phone: documents.add(one),
      tablet: documents.add({ ...one, variant: "tablet" }),
    });
    const coverage = ["phone", "tablet"].map((variant) => ({ variant, complete: true }));
    const before = {
      ...twoScreens,
      coverage,
      flows: { "cards/block": both(cards), "home/open": both(home) },
    };
    const lost = await report([], [cards, home], { before });
    expect(reduced(lost)).toEqual([{ what: "variant_removed", variants: ["tablet"] }]);
    // One flow alone is named.
    const flows = { ...before.flows, "home/open": { phone: documents.add(home) } };
    const less = await report([], [], { before, after: { ...before, flows } });
    expect(less.reduced).toEqual([
      { what: "variant_removed", flow: "home/open", title: "open", variants: ["tablet"] },
    ]);
  });

  it("pictures that another renderer drew", async () => {
    const after = { renderer: { family: "macos/test", versions: { test: "1" } } };
    const made = await report([cards], [at("cards", "block", "green")], { after });
    expect(reduced(made)).toEqual([
      { what: "renderer_changed", detail: "linux/test → macos/test" },
    ]);
  });

  it("files that decide what is recorded", async () => {
    const settings = { guarded: ["test/support/*"] };
    const files = [".github/workflows/flows.yml", "lib/cart.dart", "test/support/shop.dart"];
    const made = await report([cards], [cards], { files, settings });
    expect(reduced(made).map(({ file }) => file)).toEqual([files[0], files[2]]);
  });

  it("is nothing for a project that records its first flows", async () => {
    const made = await report([], [cards], { files: ["goldenflows.json"] });
    expect(made).toMatchObject({ verdict: "expected", reduced: [] });
  });

  it("isn't a flow that only got another name", async () => {
    const renamed = at("cards", "freeze", "blue", { title: "block", renamedFrom: ["cards/block"] });
    expect((await report([cards], [renamed])).verdict).toBe("unchanged");
  });
});

it("sets flows apart that differ by themselves, but not when they are removed", async () => {
  const [before, after] = [at("home", "map", "blue"), at("home", "map", "green")];
  const told = { scope: "none", unstable: ["home/map"] };
  const made = await report([before], [after], told);
  expect(made).toMatchObject({ verdict: "unchanged", flows: [{ judgement: "unstable" }] });
  expect((await report([before], [], told)).verdict).toBe("unexpected");
  expect(isWorthShowing(made)).toBe(false);
});

it("says when screen code changed and no flow shows it", async () => {
  const settings = { screens: ["lib/*"] };
  const files = ["README.md", "lib/cart.dart"];
  const blue = at("cards", "block", "blue");
  const blind = await report([blue], [blue], { files, settings });
  expect(blind).toMatchObject({ verdict: "unchanged", blind: ["lib/cart.dart"] });
  const seen = await report([blue], [at("cards", "block", "green")], { files, settings });
  expect(seen.blind).toEqual([]);
  expect(files.filter((file) => isTold(file, settings))).toEqual(["lib/cart.dart"]);
});

it("is worth showing when a flow changed or less is checked, not when a file was only edited", async () => {
  const blue = at("cards", "block", "blue");
  const edited = await report([blue], [blue], { files: ["goldenflows.json"] });
  expect(edited).toMatchObject({ verdict: "reduced", reduced: [{ what: "file_edited" }] });
  expect(isWorthShowing(edited)).toBe(false);
  expect(isWorthShowing(await report([blue], [at("cards", "block", "green")]))).toBe(true);
  expect(isWorthShowing({ flows: [], reduced: [{ what: "not_run" }] })).toBe(true);
});
