import { afterEach, expect, it, vi } from "vitest";
import { readAccess } from "../src/access.ts";
import { Firestore } from "../src/firestore.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const root = "https://firestore.googleapis.com/v1/projects/flows/databases/(default)/documents";
const firestore = new Firestore({ project: "flows", token: async () => "secret" });
const stored = (path: string, fields?: object) => ({
  name: `projects/flows/databases/(default)/documents/${path}`,
  updateTime: "2026-12-23T10:00:00.123456Z",
  ...(fields && { fields }),
});
const fails = (status: number, reason: string) => () =>
  Promise.resolve(Response.json({ error: { status: reason } }, { status }));

it("reads the rules and owners to the last page, without what isn't a rule", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const asked = vi.fn(async (url: string, _?: RequestInit) => {
    if (url.startsWith(`${root}/owners?`)) {
      return Response.json({ documents: [stored("owners/Robin@example.com")] });
    }
    if (url.includes("pageToken=two")) {
      const values = [{ stringValue: "shop" }];
      return Response.json({
        documents: [
          stored("access/kit@example.org", { projects: { arrayValue: { values } } }),
          stored("access/lee@example.org", { projects: { arrayValue: {} } }),
          // Somebody typed something else in the console.
          stored("access/ada@example.org", { projects: { stringValue: "shop" } }),
        ],
      });
    }
    return Response.json({
      documents: [stored("access/*@example.com"), stored("access/*")],
      nextPageToken: "two",
    });
  });
  vi.stubGlobal("fetch", asked);
  const { rules, owners } = await readAccess(firestore);
  expect(rules.map(({ text, projects }) => [text, projects])).toEqual([
    ["*@example.com", undefined],
    ["kit@example.org", ["shop"]],
    ["lee@example.org", []],
    ["ada@example.org", []],
  ]);
  expect([...owners]).toEqual(["robin@example.com"]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('"*" in access is not a rule'));
  expect(asked.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: "Bearer secret" });
});

it("writes only under its conditions", async () => {
  const asked = vi.fn(async (_: string, __?: RequestInit) => Response.json({}));
  vi.stubGlobal("fetch", asked);
  const fields = { name: "a", on: true, projects: ["shop"] };
  expect(await firestore.create("keys", "a@b", fields)).toBe(true);
  await firestore.patch("keys", "a", { name: "b" });
  await firestore.patch("keys", "a", { name: "b" }, "2026");
  await firestore.remove("keys", "a", "2026");
  await firestore.remove("keys", "a");
  expect(asked.mock.calls.map(([url]) => url)).toEqual(Array(5).fill(`${root}:commit`));
  const name = "projects/flows/databases/(default)/documents/keys/a";
  const patch = {
    update: { name, fields: { name: { stringValue: "b" } } },
    updateMask: { fieldPaths: ["name"] },
  };
  expect(asked.mock.calls.map(([, init]) => JSON.parse(`${init?.body}`).writes[0])).toEqual([
    {
      update: {
        name: `${name}@b`,
        fields: {
          name: { stringValue: "a" },
          on: { booleanValue: true },
          projects: { arrayValue: { values: [{ stringValue: "shop" }] } },
        },
      },
      updateMask: { fieldPaths: ["name", "on", "projects"] },
      currentDocument: { exists: false },
    },
    { ...patch, currentDocument: { exists: true } },
    { ...patch, currentDocument: { updateTime: "2026" } },
    { delete: name, currentDocument: { updateTime: "2026" } },
    { delete: name },
  ]);
});

it("says when a condition isn't met, and fails when it can't be asked", async () => {
  vi.stubGlobal("fetch", fails(409, "ALREADY_EXISTS"));
  expect(await firestore.create("keys", "a", {})).toBe(false);
  vi.stubGlobal("fetch", fails(400, "FAILED_PRECONDITION"));
  expect(await firestore.patch("keys", "a", {}, "2026")).toBe(false);
  vi.stubGlobal("fetch", fails(404, "NOT_FOUND"));
  expect(await firestore.get("keys", "a")).toBeUndefined();
  // Without a database everything is not found, and that must not look like having no rules.
  await expect(firestore.list("access")).rejects.toThrow("roles/datastore.user");
  vi.stubGlobal("fetch", fails(403, "PERMISSION_DENIED"));
  await expect(firestore.get("keys", "a")).rejects.toThrow("roles/datastore.user");
});
