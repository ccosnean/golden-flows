import { rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { declined, signIn } from "./sample.ts";
import { here, run } from "./terminal.ts";

describe("validate", () => {
  it("accepts a recording and counts what is in it", async () => {
    here.project.record([signIn(), { ...signIn(), variant: "phone-dark" }, declined]);
    expect(await run("validate")).toMatchObject({
      code: 0,
      out: "3 flows and 6 screens. All follow the format.",
    });
  });

  it("names everything that is wrong at once", async () => {
    const folder = here.project.record([signIn()]);
    here.project.write(".goldenflows/recording/account/sign_in/03_extra.png", "");
    here.project.write(
      ".goldenflows/recording/account/moved/flow.json",
      JSON.stringify({ schema: 2 }),
    );
    here.project.write(".goldenflows/recording/account/broken/flow.json", "{");
    rmSync(join(folder, "account/sign_in/02_home.png"));
    rmSync(join(folder, "bundle.json"));
    const { code, error } = await run("validate");
    expect(code).toBe(1);
    for (const problem of [
      "bundle.json is missing",
      "account/broken/flow.json is not JSON",
      "account/moved/flow.json $: feature is missing",
      "account/sign_in/02_home.png is missing",
      "account/sign_in/03_extra.png belongs to no step",
    ]) {
      expect(error).toContain(problem);
    }
  });

  it("sees a flow in the wrong folder, an unknown variant and an empty recording", async () => {
    here.project.record([]);
    expect((await run("validate")).error).toContain("it has no flows");
    here.project.writeFlow(".goldenflows/recording/account/other", {
      ...signIn(),
      variant: "watch",
    });
    const { error } = await run("validate");
    expect(error).toContain("account/other holds the flow account/sign_in/watch");
    expect(error).toContain('"watch" is not a variant in bundle.json');
    expect((await run("validate", join(here.project.root, "nowhere"))).error).toContain(
      "no recording",
    );
  });
});
