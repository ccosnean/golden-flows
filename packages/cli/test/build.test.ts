import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { main } from "../src/main.ts";
import { SampleProject, signIn, welcome } from "./sample.ts";
import { here, index, labels, noViewer, run } from "./terminal.ts";

describe("build", () => {
  it("stores the recording of each commit and keeps its history", async () => {
    here.project.commit("Open the shop (#1)");
    here.project.record([signIn("blue"), welcome]);
    expect((await run("build", "--complete")).out).toContain("2 flows in 1 version.");
    here.project.commit("Green (#2)");
    here.project.record([signIn("green")]);
    expect((await run("build", "--complete")).out).toContain("1 flow in 2 versions.");

    const { flows, versions } = await index();
    expect(versions.map(({ label, summary, author }) => [label, summary, author])).toEqual([
      ["#1", "Open the shop", "Robin"],
      ["#2", "Green", "Robin"],
    ]);
    expect(flows[0]?.variants["phone"]?.versions).toEqual([0, 1]);
    expect(flows[1]).toMatchObject({ id: "account/welcome", removed: true });
  });

  it("doesn't take a missing flow as removed unless told that all were recorded", async () => {
    here.project.commit("One");
    here.project.record([signIn(), welcome]);
    await run("build", "--complete");
    here.project.commit("Two");
    here.project.record([signIn()]);
    expect((await run("build")).out).toContain("partial build");
    expect((await index()).flows.some((flow) => flow.removed)).toBe(false);
  });

  it("puts a build that arrives late in its place", async () => {
    const first = here.project.commit("First (#1)");
    const second = here.project.commit("Second (#2)");
    here.project.commit("Third (#3)");
    here.project.record([signIn("blue")]);
    await run("build", "--complete", "--commit", first);
    here.project.record([signIn("red")]);
    await run("build", "--complete");
    here.project.record([signIn("green")]);
    await run("build", "--complete", "--commit", second);
    expect(await labels()).toEqual(["#1", "#2", "#3"]);
    expect((await index()).flows[0]?.variants["phone"]?.versions).toEqual([0, 1, 2]);
  });

  it("refuses a commit that isn't on the main line", async () => {
    here.project.commit("One");
    here.project.record([signIn()]);
    here.project.git("branch", "other");
    here.project.commit("Two");
    await run("build", "--complete");
    here.project.git("checkout", "--quiet", "other");
    here.project.commit("Elsewhere");
    const { code, error } = await run("build", "--complete");
    expect(code).toBe(1);
    expect(error).toContain("doesn't follow");
  });

  it("doesn't guess in a shallow clone", async () => {
    here.project.commit("One");
    here.project.record([signIn()]);
    await run("build", "--complete");
    here.project.commit("Two");
    const { root } = here.project;
    const clone = join(root, "clone");
    here.project.git("clone", "--quiet", "--depth", "1", `file://${root}`, clone);
    here.project.write(
      "clone/goldenflows.json",
      JSON.stringify({ project: "shop", title: "Shop", store: join(root, ".goldenflows/store") }),
    );
    const recording = join(root, ".goldenflows/recording");
    const messages: string[] = [];
    vi.spyOn(console, "error").mockImplementation((text: string) => void messages.push(text));
    expect(await main(["build", recording, "--project", clone], noViewer)).toBe(1);
    expect(messages.join()).toContain("fetch-depth: 0");
  });

  it("links to GitHub when the project is there", async () => {
    here.project.remove();
    here.project = new SampleProject({ url: "https://github.com/someone/shop" });
    here.project.commit("Merge pull request #7 from someone/branch");
    here.project.record([signIn()]);
    await run("build", "--complete");
    expect((await index()).versions[0]).toMatchObject({
      label: "#7",
      url: "https://github.com/someone/shop/pull/7",
    });
  });

  it("joins parts that were recorded side by side, and notices a missing one", async () => {
    here.project.commit("One (#1)");
    const whole = here.project.record([signIn("blue"), welcome]);
    await run("build", whole, "--complete");
    here.project.commit("Two (#2)");
    const parts = [
      here.project.record([signIn("blue")], "part-1"),
      here.project.record([welcome], "part-2"),
    ];
    const less = await run("build", "--complete", "--shards", "2", ...parts.slice(0, 1));
    expect(less.out).toContain("1 part of the recording is missing");
    expect((await index()).flows.filter((flow) => flow.removed)).toEqual([]);
    const all = await run("build", "--complete", "--shards", "2", ...parts);
    expect(all.out).toMatch(/2 flows in 2 versions\.$/);
    const many = await run("build", "--complete", "--shards", "1", ...parts);
    expect(many).toMatchObject({ code: 2, error: expect.stringContaining("--shards says") });
  });
});
