import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { signIn } from "./sample.ts";
import { here, run } from "./terminal.ts";

describe("being used wrong", () => {
  it.each([
    [["frob"], '"frob" is not a command'],
    [["toString"], '"toString" is not a command'],
    [["host", "deploy"], "npx goldenflows host"],
    [["release"], "was given 0 arguments"],
    [["diff", "v1", "--live"], "has no --live"],
    [["diff"], "Give either"],
    [["diff", "v1", "--pull", "7"], "Give either"],
    [["build", "--title", "x"], "add --pull"],
    [["build", "--pull", "07"], "not the number"],
    [["build", "--pull", "7", "--url", "javascript:x"], "http or https"],
    [["build", "--frob"], "Unknown option"],
  ])("%j", async (args, message) => {
    const { code, error } = await run(...args);
    expect(code).toBe(2);
    expect(error).toContain(message);
  });

  it("shows the help", async () => {
    expect(await run("--help")).toMatchObject({ code: 0 });
    expect(await run()).toMatchObject({ code: 2 });
  });

  it("says that a store is damaged", async () => {
    here.project.commit("One");
    here.project.record([signIn()]);
    await run("build", "--complete");
    here.project.write(".goldenflows/store/index/main.json", "{");
    expect(await run("diff", "#1")).toMatchObject({ code: 1 });
  });

  it("explains what is wrong with goldenflows.json", async () => {
    here.project.write("goldenflows.json", '{"project":"Corner Shop","title":"x"}');
    expect((await run("reindex")).error).toContain("$.project: must match");
    here.project.write("goldenflows.json", "{");
    expect((await run("reindex")).error).toContain("is not JSON");
    rmSync(join(here.project.root, "goldenflows.json"));
    expect(await run("reindex")).toMatchObject({ code: 2 });
    expect(existsSync(join(here.project.root, ".goldenflows/store"))).toBe(false);
  });
});
