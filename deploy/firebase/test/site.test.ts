import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { DEPLOYED, prepare, readSite } from "../scripts/site.ts";
import { site } from "./sample_site.ts";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "golden-flows-site-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const saved = (value: unknown): string => {
  const file = join(folder, "site.json");
  writeFileSync(file, JSON.stringify(value));
  return file;
};

it("reads the settings, and names everything that is wrong with them", () => {
  expect(readSite(saved(site))).toEqual(site);
  expect(() => readSite(join(folder, "none.json"))).toThrow("Copy site.example.json");
  expect(() => readSite(saved({}))).toThrow(
    "title, project, site, region, bucket, web.apiKey, web.authDomain",
  );
});

it("says where the domains of an older version went", () => {
  expect(() => readSite(saved({ ...site, domains: ["example.com"] }))).toThrow("*@example.com");
});

it("makes everything firebase deploy needs", () => {
  prepare({ ...site, title: "Q&A flows" }, folder);
  const read = (path: string): string => readFileSync(join(folder, path), "utf8");
  const config = JSON.parse(read("firebase.json"));
  expect(config.hosting.rewrites).toEqual([
    { source: "**", function: { functionId: "site", region: site.region } },
  ]);
  // Everything in it is deployed, also by who follows the guide.
  const { emulators: _, ...parts } = config;
  expect(Object.keys(parts).sort()).toEqual(DEPLOYED.split(",").sort());
  const guide = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  expect(guide).toContain(`--only ${DEPLOYED}\n`);
  expect(config.storage).toEqual([{ bucket: site.bucket, rules: "storage.rules" }]);
  expect(read("firestore.rules")).toContain("allow read, write: if false;");
  expect(read("storage.rules")).toContain("allow read, write: if false;");
  expect(read("functions/login/page.html")).toContain("<h1>Q&amp;A flows</h1>");
  expect(read("functions/login/page.html")).not.toContain("__");
  const settings = JSON.parse(read("functions/settings.json"));
  expect(settings).toMatchObject({ bucket: site.bucket, project: site.project });
  expect(settings.loginPolicy).not.toContain("unsafe");
  expect(JSON.parse(read("functions/package.json")).dependencies).toEqual({
    "firebase-admin": expect.stringMatching(/^\d+\.\d+\.\d+$/),
    "firebase-functions": expect.stringMatching(/^\d+\.\d+\.\d+$/),
  });
});
