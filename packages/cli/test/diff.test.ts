import { describe, expect, it } from "vitest";
import { declined, signIn, welcome } from "./sample.ts";
import { here, run } from "./terminal.ts";

describe("diff", () => {
  it("writes what changed as Markdown", async () => {
    here.project.commit("One (#1)");
    here.project.record([signIn("blue"), welcome]);
    await run("build", "--complete");
    here.project.commit("Two (#2)");
    here.project.record([{ ...signIn("green"), title: "Log in" }, declined]);
    await run("build", "--complete");
    expect((await run("diff", "#1")).out).toBe(
      [
        "# What changed: #1 → #2",
        "",
        "## Changed (1)",
        "",
        "- **Log in** (`account/sign_in`)",
        "  - title changed",
        "  - 2. home: screen changed",
        "",
        "## New (1)",
        "",
        "- **Pay: the card is declined** (`checkout/payment_declined`): 2 screens",
        "",
        "## Removed (1)",
        "",
        "- **Welcome** (`account/welcome`): 1 screen",
      ].join("\n"),
    );
    expect((await run("diff", "#2", "#2")).out).toContain("Nothing.");
    expect(await run("diff", "#2", "#1")).toMatchObject({ code: 2 });
    expect((await run("diff", "v7")).error).toContain("The newest are: #1, #2");
  });

  it("needs a build", async () => {
    expect((await run("diff", "v1")).error).toContain("no builds yet");
    expect((await run("reindex")).error).toContain("no builds yet");
  });
});
