import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { deploy } from "../scripts/deploy.ts";
import type { Show } from "../scripts/firebase.ts";
import { DEPLOYED } from "../scripts/site.ts";
import { site } from "./sample_site.ts";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "golden-flows-deploy-"));
  writeFileSync(join(root, "site.json"), JSON.stringify(site));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Stands in for npm and firebase, and never reaches the cloud. */
function programs(answers: { code: number; said: string }[] = []) {
  const ran: string[] = [];
  const show: Show = async (program, args) => {
    ran.push(program === "npm" ? "npm install" : args.slice(1).join(" "));
    const deploys = args.includes("deploy") || args.includes("npm");
    return (deploys ? answers.shift() : undefined) ?? { code: 0, said: "" };
  };
  return { ran, show };
}

it("puts the site together and sends all of it", async () => {
  const { ran, show } = programs();
  await deploy({ root, show });
  expect(ran).toEqual([
    "npm install",
    expect.stringMatching(
      new RegExp(
        `^deploy --config .*firebase.json --project ${site.project} .*--only ${DEPLOYED}$`,
      ),
    ),
  ]);
  expect(existsSync(join(root, "out/functions/settings.json"))).toBe(true);
  // Again, over what it made the last time.
  await deploy({ root, show, only: "hosting,functions,storage" });
  expect(ran.at(-1)).toMatch(/--only hosting,functions,storage$/);
});

it("says how long builds are kept, and goes on, when Firebase stops for that", async () => {
  const stopped = {
    code: 1,
    said: "Functions successfully deployed but could not set up cleanup policy in location",
  };
  const { ran, show } = programs([stopped]);
  await deploy({ root, show });
  expect(ran.map((line) => line.split(" ")[0])).toEqual([
    "npm",
    "deploy",
    "functions:artifacts:setpolicy",
    "deploy",
  ]);
});

it("doesn't try again after another problem", async () => {
  const { ran, show } = programs([{ code: 1, said: "Permission denied" }]);
  await expect(deploy({ root, show })).rejects.toThrow("Firebase didn't take it");
  expect(ran).toHaveLength(2);
});

it("leaves a folder alone that isn't its own, and refuses parts there aren't", async () => {
  const { ran, show } = programs();
  await expect(deploy({ root, show, only: "hosting,auth" })).rejects.toThrow("--only auth");
  mkdirSync(join(root, "out"));
  writeFileSync(join(root, "out/index.html"), "Mine");
  await expect(deploy({ root, show })).rejects.toThrow("they would be lost");
  expect(existsSync(join(root, "out/index.html"))).toBe(true);
  expect(ran).toEqual([]);
});
