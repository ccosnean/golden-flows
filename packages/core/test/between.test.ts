import { beforeEach, expect, it } from "vitest";
import {
  type Build,
  changesBetween,
  countChanges,
  type Flow,
  makeLine,
  readHistory,
  type StoredBuild,
} from "../src/index.ts";
import { Documents, flow, sha, step, twoScreens } from "./made_up.ts";

let documents: Documents;
let loaded: number;
beforeEach(() => {
  documents = new Documents();
  loaded = 0;
});

const named = (name: string, look: string): Flow => flow([step("home", look)], { name });

async function between(builds: StoredBuild[], from: number, to: number) {
  let count = 0;
  const made = makeLine({
    project: { id: "shop", title: "Shop" },
    line: "main",
    builds,
    document: documents.get,
    sha256: () => sha(`computed ${count++}`),
  });
  const differences = await changesBetween(made.index, from, to, async (id) => {
    loaded++;
    const history = readHistory(JSON.parse(made.documents.get(id) ?? "null"));
    if (!history.ok) throw new Error("not a history");
    return history.value;
  });
  return {
    differences,
    counts: countChanges(differences),
    statuses: Object.fromEntries(differences.map(({ flow: { id }, status }) => [id, status])),
  };
}

it("tells changed, new and removed flows apart, and opens no other", async () => {
  const same = named("same", "white");
  const { statuses, counts, differences } = await between(
    [
      documents.build("a", [], [same, named("changed", "blue"), named("gone", "red")]),
      documents.build("b", ["a"], [same, named("changed", "green"), named("added", "red")]),
    ],
    0,
    1,
  );
  expect(statuses).toEqual({
    "account/added": "new",
    "account/changed": "changed",
    "account/gone": "removed",
  });
  expect(counts).toEqual({ changed: 1, new: 1, removed: 1 });
  expect(loaded).toBe(3);
  const [added, changed, gone] = differences.map(({ variants }) => variants["phone"]);
  expect(added?.before).toBeUndefined();
  expect(documents.get(changed?.before ?? "").steps[0]?.picture?.pixels).toBe(sha("blue"));
  expect(documents.get(changed?.after ?? "").steps[0]?.picture?.pixels).toBe(sha("green"));
  expect(gone?.after).toBeUndefined();
});

it("leaves out what was changed back, or came and went", async () => {
  const blue = named("home", "blue");
  const { differences } = await between(
    [
      documents.build("a", [], [blue]),
      documents.build("b", ["a"], [named("home", "red"), named("short", "red")]),
      documents.build("c", ["b"], [blue]),
    ],
    0,
    2,
  );
  expect(differences).toEqual([]);
});

it("doesn't call a flow new or removed because of one of its variants", async () => {
  const phone = named("home", "blue");
  const tablet = { ...phone, variant: "tablet" };
  const both: Partial<Build> = {
    ...twoScreens,
    coverage: ["phone", "tablet"].map((variant) => ({ variant, complete: true })),
    flows: { "account/home": { phone: documents.add(phone), tablet: documents.add(tablet) } },
  };
  const one: Partial<Build> = {
    ...both,
    flows: { "account/home": { phone: documents.add(phone) } },
  };
  const added = await between(
    [documents.build("a", [], [], one), documents.build("b", ["a"], [], both)],
    0,
    1,
  );
  expect(added.statuses).toEqual({ "account/home": "changed" });
  expect(Object.keys(added.differences[0]?.variants ?? {})).toEqual(["tablet"]);
  const removed = await between(
    [documents.build("a", [], [], both), documents.build("b", ["a"], [], one)],
    0,
    1,
  );
  expect(removed.statuses).toEqual({ "account/home": "changed" });
});
