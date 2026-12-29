import { describe, expect, it } from "vitest";
import { declined, payLater, type SampleFlow, signIn, welcome } from "./sample.ts";
import { here, run } from "./terminal.ts";

/** Records `flows` as the main line at a new commit. */
async function onMain(message: string, flows: SampleFlow[]): Promise<void> {
  // There is no branch before the first commit.
  if (here.project.git("branch") !== "") here.project.git("checkout", "--quiet", "main");
  here.project.commit(message);
  here.project.record(flows);
  expect((await run("build", "--complete")).code).toBe(0);
}

async function pull(number: number, flows: SampleFlow[]): Promise<void> {
  here.project.git("checkout", "--quiet", "-B", `work-${number}`, "main");
  here.project.commit(`Work on ${number}`);
  here.project.record(flows);
  expect((await run("build", "--complete", "--pull", `${number}`)).code).toBe(0);
}

describe("merged", () => {
  it("is quiet when main became what the pull request showed", async () => {
    await onMain("Open the shop (#1)", [signIn("blue")]);
    expect((await run("merged")).out).toBe("This is the first version.");
    await pull(2, [signIn("green"), welcome]);
    await onMain("Green (#2)", [signIn("green"), welcome]);
    const { code, out } = await run("merged");
    expect([code, out]).toEqual([0, expect.stringMatching(/^2 flows changed since .{7}, as #2 /)]);
    await onMain("Words (#3)", [signIn("green"), welcome]);
    expect((await run("merged")).out).toContain("No flow changed since");
  });

  it("names what came out otherwise than the pull request showed", async () => {
    await onMain("Open the shop (#1)", [signIn("blue")]);
    await pull(2, [signIn("green")]);
    await onMain("Green (#2)", [signIn("red")]);
    const { code, out } = await run("merged");
    expect(code).toBe(1);
    expect(out).toContain("1 flow changed on the main branch in a way that no pull request showed");
    expect(out).toContain("Sign in, account/sign_in: changed");
  });

  it("knows about several merges, and commits that had no pull request", async () => {
    await onMain("Open the shop (#1)", [signIn("blue")]);
    await pull(2, [signIn("green")]);
    await pull(3, [signIn("blue"), welcome]);
    here.project.git("checkout", "--quiet", "main");
    here.project.commit("Green (#2)");
    // Together they are neither of the two, and each was shown.
    await onMain("Welcome (#3)", [signIn("green"), welcome]);
    expect((await run("merged")).out).toContain("as #3, #2 showed");

    await onMain("A quick fix", [signIn("green"), welcome, payLater]);
    const pushed = await run("merged");
    expect([pushed.code, pushed.out]).toEqual([1, expect.stringContaining("No pull request was")]);
    await onMain("Refuse (#9)", [signIn("green"), welcome, payLater, declined]);
    expect((await run("merged")).out).toContain("Never recorded: #9.");
  });

  it("needs a build of the commit", async () => {
    await onMain("Open the shop (#1)", [welcome]);
    here.project.commit("Not recorded");
    expect((await run("merged")).error).toContain("has no build on the main branch");
  });
});

describe("describe", () => {
  it("judges a pull request again when its description says something else", async () => {
    await onMain("Open the shop (#1)", [signIn("blue")]);
    expect((await run("describe", "2")).error).toContain("--description <file>");
    here.project.write("body.md", "```flows\naccount/*: A green home\n```");
    const file = `${here.project.root}/body.md`;
    expect((await run("describe", "2", "--description", file)).out).toContain("wasn't recorded");
    await pull(2, [signIn("green")]);
    const { out } = await run("describe", "2", "--description", file, "--title", "Green");
    expect(out).toBe("Read pull request 2 again. 1 flow changed as expected.");
    expect((await run("report", "2")).out).toContain("given only after a recording");
    await run("close", "2");
    expect((await run("describe", "2", "--description", file)).out).toContain("is closed");
  });

  it("says when nothing could be recorded, in the place of the last report", async () => {
    await onMain("Open the shop (#1)", [signIn("blue")]);
    await pull(2, [signIn("green")]);
    const report = (await run("report", "2")).out;
    here.project.write("body.md", `Mine.\n\n${report}\n\nMine too.`);
    const file = `${here.project.root}/body.md`;
    const url = "https://example.com/run/1";
    const { out } = await run("report", "2", "--failed", url, "--description", file);
    expect(out).toMatch(/^Mine\.\n\n<!--[\s\S]*nothing could be recorded[\s\S]*-->\n\nMine too\.$/);
    expect(out).toContain(`[See why](${url})`);
    expect(out).not.toContain("Sign in");
  });
});
