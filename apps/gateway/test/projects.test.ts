import { readProjects } from "@golden-flows/core";
import { expect, it } from "vitest";
import { homePage } from "../src/pages.ts";
import { listProjects } from "../src/projects.ts";

const image = (letter: string) => `${letter.repeat(64)}.png`;
const flow = (id: string, cover: string[], more = {}) => ({
  id,
  title: id,
  kind: "happy",
  variants: {
    light: {
      document: "d".repeat(64),
      history: "e".repeat(64),
      steps: 2,
      problems: 0,
      versions: [0],
      cover,
    },
  },
  ...more,
});
const index = {
  schema: 2,
  project: { id: "shop", title: "Corner Shop" },
  line: "main",
  updated: "2026-12-23T10:00:00Z",
  defaultVariant: "light",
  variants: { light: { width: 393, height: 852, density: 1 } },
  versions: [
    {
      build: "b".repeat(64),
      commit: "c".repeat(40),
      date: "2026-12-23T10:00:00Z",
      label: "1.0",
      renderer: { family: "linux/flutter-test", versions: { flutter: "3.47.9" } },
    },
  ],
  search: "f".repeat(64),
  flows: [
    flow("cart/add", [image("0"), image("1")]),
    flow("cart/buy", [image("0"), image("1")]),
    flow("cart/leave", [image("2")]),
    flow("cart/old", [image("3")], { removed: true }),
  ],
};
const pull = (number: number, state: string) => ({
  number,
  title: "Work",
  state,
  updated: "2026-12-20T10:00:00Z",
  changes: { changed: 0, new: 0, removed: 0 },
});
const bucket: Record<string, unknown> = {
  "shop/index/main.json": index,
  "shop/index/pulls.json": { schema: 2, pulls: [pull(2, "open"), pull(1, "merged")] },
  "app/index/pulls.json": { schema: 2, pulls: [pull(1, "open")] },
  "zebra/index/main.json": { schema: 99 },
};
const read = async (path: string) =>
  path in bucket ? new TextEncoder().encode(JSON.stringify(bucket[path])) : undefined;

it("lists the projects by title, also one without a main line or that can't be read", async () => {
  const list = await listProjects(["shop", "Not a project", "zebra", "app"], read);
  expect(list.projects).toEqual([
    { id: "app", title: "app", flows: 0, pulls: 1, cover: [] },
    {
      id: "shop",
      title: "Corner Shop",
      flows: 3,
      pulls: 1,
      updated: "2026-12-23T10:00:00Z",
      cover: [image("1"), image("2")],
    },
    { id: "zebra", title: "zebra", flows: 0, pulls: 0, cover: [] },
  ]);
  expect(readProjects(list).ok).toBe(true);
  const page = homePage("Our flows", list.projects, { email: "kit@example.com", isOwner: false });
  expect(page).toContain("3 flows · 1 open pull request · updated 23 Dec 2026");
  expect(page).toContain(`src="/shop/data/objects/${image("1")}"`);
  expect(page).toContain("Nothing on its main line yet");
  // A title is text, whatever is in it.
  const [one] = list.projects;
  const odd = homePage("<b>", [{ ...one, id: "a", title: "<i>", flows: 0, pulls: 0, cover: [] }], {
    email: "olive@example.com",
    isOwner: true,
  });
  expect(odd).toContain("&#60;b&#62;");
  expect(odd).toContain("&#60;i&#62;");
  expect(odd).not.toMatch(/<[bi]>/);
  // Nothing to look at yet, so an owner gets to where the keys are.
  expect(odd).toContain('href="/a/settings"');
});

it("tells two projects with the same title apart", async () => {
  const same = async (path: string) =>
    path.endsWith("main.json") ? read("shop/index/main.json") : undefined;
  const { projects } = await listProjects(["web", "app"], same);
  expect(projects.map(({ title }) => title)).toEqual(["Corner Shop (app)", "Corner Shop (web)"]);
});
