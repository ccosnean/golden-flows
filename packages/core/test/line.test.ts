import { beforeEach, describe, expect, it } from "vitest";
import {
  type Build,
  bestBuild,
  buildAtOrBefore,
  canonicalJson,
  entryAt,
  type Flow,
  type History,
  type LineInput,
  makeLine,
  orderBuilds,
  type Ref,
  readHistory,
  readIndex,
  readSearch,
  type StoredBuild,
} from "../src/index.ts";
import { commitOf, Documents, flow, sha, step, twoScreens } from "./made_up.ts";

let documents: Documents;
beforeEach(() => {
  documents = new Documents();
});

const blue = flow([step("home", "blue")]);
const red = flow([step("home", "red")]);
const pay = flow([step("cart", "white")], { feature: "checkout", name: "pay", title: "Pay" });

function line(builds: StoredBuild[], more: Partial<LineInput> = {}) {
  let count = 0;
  const made = makeLine({
    project: { id: "shop", title: "Shop" },
    line: "main",
    builds,
    document: documents.get,
    sha256: () => sha(`computed ${count++}`),
    ...more,
  });
  expect(readIndex(made.index)).toEqual({ ok: true, value: made.index });
  const read = (id: string): unknown => JSON.parse(made.documents.get(id) ?? "null");
  expect(readSearch(read(made.index.search)).ok).toBe(true);
  const history = (id: string, variant = "phone"): History => {
    const summary = made.index.flows.find((candidate) => candidate.id === id)?.variants[variant];
    const found = readHistory(read(summary?.history ?? ""));
    if (!found.ok) throw new Error(JSON.stringify(found.problems));
    return found.value;
  };
  const versions = (id: string): (number | string)[] =>
    history(id).entries.map((entry) =>
      entry.removed ? `${entry.version} removed` : entry.version,
    );
  return { ...made, history, versions, search: read(made.index.search) };
}

describe("history", () => {
  it("has an entry only where a person can see a difference", () => {
    const noted = flow([{ ...step("home", "blue"), note: "Look here" }], { tags: ["new"] });
    const made = line([
      documents.build("a", [], [blue]),
      documents.build("b", ["a"], [blue]),
      documents.build("c", ["b"], [noted]),
      documents.build("d", ["c"], [red]),
    ]);
    expect(made.versions("account/sign_in")).toEqual([0, 3]);
    // The note came later, and is shown on the entry it belongs to.
    const first = entryAt(made.history("account/sign_in"), 1);
    expect(documents.get(first?.document ?? "")).toEqual(noted);
  });

  it("sees another title, start and action, and not another file of the same picture", () => {
    const [home] = blue.steps;
    const rewritten: Flow = {
      ...blue,
      steps: [{ ...step("home", "blue"), image: `${sha("x")}.png` }],
    };
    expect(home?.image).not.toBe(rewritten.steps[0]?.image);
    const made = line([
      documents.build("a", [], [blue]),
      documents.build("b", ["a"], [rewritten]),
      documents.build("c", ["b"], [{ ...blue, title: "Log in" }]),
      documents.build("d", ["c"], [{ ...blue, title: "Log in", entry: "Open the app" }]),
    ]);
    expect(made.versions("account/sign_in")).toEqual([0, 2, 3]);
  });

  it("keeps a removed flow, and takes it back when it returns", () => {
    const builds = [
      documents.build("a", [], [blue, pay]),
      documents.build("b", ["a"], [pay]),
      documents.build("c", ["b"], [blue, pay]),
    ];
    const gone = line(builds.slice(0, 2));
    expect(gone.versions("account/sign_in")).toEqual([0, "1 removed"]);
    expect(gone.index.flows[0]).toMatchObject({ id: "account/sign_in", removed: true });
    expect(entryAt(gone.history("account/sign_in"), 1)).toBeUndefined();

    const back = line(builds);
    expect(back.versions("account/sign_in")).toEqual([0, "1 removed", 2]);
    expect(back.index.flows[0]).not.toHaveProperty("removed");
  });

  it("doesn't take a flow as removed when not everything was recorded", () => {
    const made = line([
      documents.build("a", [], [blue, pay]),
      documents.build("b", ["a"], [pay], { complete: false }),
    ]);
    expect(made.versions("account/sign_in")).toEqual([0]);
  });

  it("follows a renamed flow", () => {
    const renamed = { ...blue, name: "log_in", renamedFrom: ["account/sign_in"] };
    const made = line([
      documents.build("a", [], [red]),
      documents.build("b", ["a"], [blue]),
      documents.build("c", ["b"], [renamed]),
    ]);
    expect(made.index.flows.map((found) => found.id)).toEqual(["account/log_in"]);
    expect(made.versions("account/log_in")).toEqual([0, 1]);
  });

  it("follows a rename in one variant at a time", () => {
    const renamed = { ...blue, name: "log_in", renamedFrom: ["account/old", "account/sign_in"] };
    const all = Object.keys(twoScreens.variants).map((variant) => ({ variant, complete: true }));
    const id = documents.add(blue);
    const made = line([
      documents.build("a", [], [], {
        ...twoScreens,
        coverage: all,
        flows: { "account/sign_in": { phone: id, tablet: id } },
      }),
      documents.build("b", ["a"], [renamed], twoScreens),
    ]);
    expect(made.versions("account/log_in")).toEqual([0]);
    // The tablet was not recorded, so its history waits under the old address.
    expect(made.history("account/sign_in", "tablet").entries).toHaveLength(1);
  });

  it("starts anew when the old address is still in use", () => {
    const copy = { ...blue, name: "log_in", renamedFrom: ["account/sign_in"] };
    const made = line([
      documents.build("a", [], [blue]),
      documents.build("b", ["a"], [blue, copy]),
    ]);
    expect(made.versions("account/log_in")).toEqual([1]);
    expect(made.versions("account/sign_in")).toEqual([0]);
  });

  it("doesn't compare the pictures of two renderers", () => {
    const other: Partial<Build> = { renderer: { family: "macos/test", versions: { test: "1" } } };
    const made = line([
      documents.build("a", [], [blue]),
      documents.build("b", ["a"], [red], other),
      documents.build("c", ["b"], [blue], other),
    ]);
    expect(made.versions("account/sign_in")).toEqual([0, 2]);
  });

  it("follows each variant on its own", () => {
    const both = (phone: Flow, tablet: Flow): Partial<Build> => ({
      ...twoScreens,
      coverage: Object.keys(twoScreens.variants).map((variant) => ({ variant, complete: true })),
      flows: { "account/sign_in": { phone: documents.add(phone), tablet: documents.add(tablet) } },
    });
    const made = line([
      documents.build("a", [], [], both(blue, blue)),
      documents.build("b", ["a"], [], both(blue, red)),
    ]);
    expect(made.history("account/sign_in", "phone").entries).toHaveLength(1);
    expect(made.history("account/sign_in", "tablet").entries).toHaveLength(2);
    expect(made.index.axes).toEqual(twoScreens.axes);

    // Without the tablet, what it showed is no longer part of the project.
    const later = line([
      documents.build("a", [], [], both(blue, red)),
      documents.build("b", ["a"], [blue]),
    ]);
    expect(later.index.axes).toBeUndefined();
    expect(Object.keys(later.index.flows[0]?.variants ?? {})).toEqual(["phone"]);
  });
});

describe("the order of builds", () => {
  const builds = (): StoredBuild[] => [
    documents.build("a", [], [blue]),
    documents.build("b", ["a"], [red]),
    // Recorded before b arrived, so it lists the commits back to a.
    documents.build("c", ["b", "a"], [pay, red]),
    documents.build("d", ["x", "c"], [pay]),
  ];

  it("is the order of the commits, however they arrive", () => {
    const [a, b, c, d] = builds();
    if (!a || !b || !c || !d) throw new Error("four builds");
    const expected = canonicalJson(line([a, b, c, d]).index);
    for (const arrived of [
      [d, c, b, a],
      [c, a, d, b],
      [b, d, a, c],
    ]) {
      const { line: ordered, outside } = orderBuilds(arrived, commitOf("d"));
      expect(outside).toEqual([]);
      expect(canonicalJson(line(ordered).index)).toBe(expected);
    }
  });

  it("leaves out builds that aren't on the line", () => {
    const lost = documents.build("lost", ["a"], [blue]);
    const { line: ordered, outside } = orderBuilds([...builds(), lost], commitOf("d"));
    expect(ordered).toHaveLength(4);
    expect(outside).toEqual([lost]);
    expect(orderBuilds(builds(), commitOf("nowhere")).line).toEqual([]);
  });

  it("takes the latest complete build of a commit", () => {
    const at = (created: string, complete: boolean) =>
      documents.build("a", [], [blue], { created, complete });
    const old = at("2026-01-01T10:00:00Z", true);
    const latest = at("2026-01-02T10:00:00Z", true);
    const partial = at("2026-01-03T10:00:00Z", false);
    expect(bestBuild([old, partial, latest])).toBe(latest);
    expect(bestBuild([])).toBeUndefined();
  });
});

describe("versions", () => {
  const release = (name: string, commit: string, live = false): Ref => ({
    schema: 2,
    type: "release",
    name,
    commit: commitOf(commit),
    live,
    updated: "2026-01-01T10:00:00Z",
  });

  it("shows a release on the build it shipped", () => {
    const builds = [
      documents.build("a", ["before"], [blue]),
      documents.build("c", ["b", "a"], [red], { pull: { number: 12, title: "Red" } }),
      documents.build("d", ["c"], [blue]),
    ];
    // b changed nothing that was recorded, so its release shipped what a has.
    const releases = [release("v1", "b", true), release("v2", "c", true), release("v0", "before")];
    const { index } = line(builds, {
      releases,
      project: { id: "shop", title: "Shop", url: "https://github.com/someone/shop" },
    });
    expect(index.versions.map(({ label, live }) => [label, live])).toEqual([
      ["v1", undefined],
      ["v2", true],
      [commitOf("d").slice(0, 7), undefined],
    ]);
    expect(index.versions[1]?.summary).toBe("Red");
    expect(index.versions[2]?.url).toBe(`https://github.com/someone/shop/commit/${commitOf("d")}`);
    expect(buildAtOrBefore(builds, commitOf("before"))).toBeUndefined();
    expect(buildAtOrBefore(builds, commitOf("unknown"))).toBeUndefined();
  });

  it("shows a release that is newer than every build, and several on one build", () => {
    const only = documents.build("a", [], [blue]);
    const later = { ...release("v2", "not recorded"), build: only.id };
    const { index } = line([only], {
      releases: [release("v1", "a"), later, release("v3", "lost")],
    });
    expect(index.versions[0]).toMatchObject({ label: "v2", releases: ["v1", "v2"] });

    // Named after the newest that customers have, by number and not by letter.
    const live = ["v1.10", "v1.9"].map((name) => release(name, "a", true));
    const mixed = line([only], { releases: [...live, release("v2-trial", "a")] }).index;
    expect(mixed.versions[0]?.label).toBe("v1.10");
  });

  it("looks past ancestors that go further back than the build before", () => {
    const builds = [documents.build("b", ["a"], [blue]), documents.build("c", ["b", "a"], [red])];
    expect(buildAtOrBefore(builds.slice(1), commitOf("a"))).toBeUndefined();
    expect(buildAtOrBefore(builds, commitOf("a"))).toBeUndefined();
  });

  it("names a build whose commit has neither message nor pull request title", () => {
    const commit = { sha: commitOf("a"), date: "2026-01-01T09:00:00Z", author: "Robin" };
    const { index } = line([documents.build("a", [], [blue], { commit, pull: { number: 7 } })]);
    expect(index.versions[0]).toMatchObject({ label: "#7", author: "Robin" });
    expect(index.versions[0]).not.toHaveProperty("summary");
  });

  it("marks a draft", () => {
    const made = line([
      documents.build("a", [], [blue]),
      documents.build("a", [], [red], { draft: true, created: "2026-02-01T10:00:00Z" }),
    ]);
    expect(made.index.versions[1]).toMatchObject({ label: "Draft", draft: true });
  });

  it("needs a build", () => {
    expect(() => line([])).toThrow("at least one build");
  });
});

it("puts the words of a flow in the search data", () => {
  const full = flow(
    [
      { ...step("form", "white", "Tap “Next”"), note: "Next is off" },
      { ...step("home", "blue"), problem: { text: "The name is cut" } },
    ],
    { entry: "Open the app", outcome: "Signed in", flags: { fast: true }, conditions: { a: "b" } },
  );
  const made = line([documents.build("a", [], [full])]);
  expect(made.search).toEqual({
    schema: 2,
    flows: {
      "account/sign_in": {
        entry: "Open the app",
        outcome: "Signed in",
        steps: [
          { name: "form", action: "Tap “Next”", note: "Next is off" },
          { name: "home", problem: "The name is cut" },
        ],
      },
    },
  });
  expect(made.index.flows[0]).toMatchObject({ flags: { fast: true }, conditions: { a: "b" } });
  expect(made.index.flows[0]?.variants["phone"]).toMatchObject({ steps: 2, problems: 1 });
});
