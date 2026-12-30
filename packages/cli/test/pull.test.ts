import { rmSync } from "node:fs";
import { join } from "node:path";
import { type Read, readIndex, readPulls } from "@goldenflows/core";
import { FolderStore, readDocument } from "@goldenflows/store";
import { describe, expect, it } from "vitest";
import { declined, signIn, welcome } from "./sample.ts";
import { here, labels, run } from "./terminal.ts";

describe("pull requests", () => {
  const read = async <T>(path: string, reader: (document: unknown) => Read<T>): Promise<T> => {
    const store = new FolderStore(join(here.project.root, ".goldenflows/store"));
    const found = await readDocument(store, path, reader);
    if (found === undefined) throw new Error(`no ${path}`);
    return found;
  };
  const list = async () => (await read("index/pulls.json", readPulls)).pulls;

  /** Main has two versions, and pull request 7 left it after the first. */
  async function branchOff(): Promise<void> {
    here.project.commit("Open the shop (#1)");
    here.project.record([signIn("blue"), welcome]);
    await run("build", "--complete");
    here.project.git("checkout", "--quiet", "-b", "work");
    here.project.commit("Make it green");
    here.project.record([signIn("green"), declined]);
  }

  it("compares one with the main line as it was when it left", async () => {
    await branchOff();
    here.project.git("checkout", "--quiet", "main");
    here.project.commit("Someone else (#2)");
    const recording = here.project.record([signIn("red"), welcome], "main-recording");
    await run("build", recording, "--complete");

    const made = await run("build", "--complete", "--commit", "work", "--pull", "7");
    expect(made).toMatchObject({
      code: 0,
      out: "Built pull request 7. 2 flows changed, 1 flow added, 1 thing checked less than before.",
    });
    const pull = await read("index/pull-7.json", readIndex);
    expect(pull.versions.map(({ label }) => label)).toEqual(["#1", "#7"]);
    expect(await list()).toEqual([
      expect.objectContaining({
        number: 7,
        title: "Make it green",
        state: "open",
        author: "Robin",
        changes: { changed: 1, new: 1, removed: 1 },
      }),
    ]);
    // The main line doesn't know about it.
    expect(await labels()).toEqual(["#1", "#2"]);
    expect((await run("reindex")).out).toBe("2 flows in 2 versions. 1 pull request.");
    expect((await run("diff", "--pull", "7")).out).toContain("# What changed: #1 → #7");
  });

  it("follows a new push, keeps its name and is merged with the main line", async () => {
    await branchOff();
    const url = "https://example.com/7";
    await run("build", "--complete", "--pull", "7", "--title", "Green", "--url", url);
    here.project.commit("Oh, red then");
    here.project.record([signIn("red"), welcome]);
    await run("build", "--complete", "--pull", "7");
    expect(await list()).toEqual([
      expect.objectContaining({ title: "Green", url, changes: { changed: 1, new: 0, removed: 0 } }),
    ]);

    here.project.git("checkout", "--quiet", "main");
    here.project.commit("Green (#7)");
    await run("build", "--complete");
    expect(await list()).toMatchObject([{ number: 7, state: "merged" }]);
    expect((await run("close", "7")).out).toContain("is merged");
    expect(await labels()).toEqual(["#1", "#7"]);
  });

  it("is only in the list and the description while something is different", async () => {
    await branchOff();
    const about = join(here.project.root, "about.md");
    here.project.write("about.md", "Why.");
    const written = async () => (await run("report", "7", "--description", about)).out;
    await run("build", "--complete", "--pull", "7");
    expect(await list()).toHaveLength(1);
    here.project.write("about.md", await written());
    // The next push takes it back.
    here.project.commit("As it was");
    here.project.record([signIn("blue"), welcome]);
    expect((await run("build", "--complete", "--pull", "7")).out).toContain("No flow changed");
    expect(await list()).toEqual([]);
    expect(await written()).toBe("Why.");
    expect((await run("report", "7")).out).toContain("### Flows: No flow changed");
    await run("reindex");
    expect(await list()).toEqual([]);
  });

  it("can be closed, and opened again by a push", async () => {
    await branchOff();
    await run("build", "--complete", "--pull", "7");
    expect((await run("close", "7")).code).toBe(0);
    expect(await list()).toMatchObject([{ state: "closed" }]);
    await run("build", "--complete", "--pull", "7");
    expect(await list()).toMatchObject([{ state: "open" }]);
    expect((await run("close", "8")).error).toContain("no pull request 8");
    expect((await run("diff", "--pull", "8")).error).toContain("no pull request 8");
  });

  it("says what is missing to compare it with", async () => {
    here.project.commit("One");
    here.project.record([signIn()]);
    expect((await run("build", "--pull", "7")).error).toContain("Build the main branch first");
    const first = here.project.git("rev-parse", "HEAD");
    here.project.commit("Two");
    await run("build", "--complete");
    expect((await run("build", "--pull", "7")).error).toContain("on the main branch already");
    here.project.git("checkout", "--quiet", "-b", "early", first);
    here.project.commit("Work");
    expect((await run("build", "--pull", "7")).error).toContain("goldenflows build --commit");
    here.project.git("checkout", "--quiet", "--orphan", "elsewhere");
    here.project.commit("Unrelated");
    expect((await run("build", "--pull", "7")).error).toContain("fetch-depth: 0");
  });

  it("names the build that is gone from the store", async () => {
    await branchOff();
    await run("build", "--complete", "--pull", "7");
    rmSync(join(here.project.root, ".goldenflows/store/previews"), { recursive: true });
    expect((await run("reindex")).error).toContain("which pull request 7 needs");
  });

  it("holds what changes against what it said it would", async () => {
    here.project.write("goldenflows.json", JSON.stringify({ ...config, guarded: ["test/*"] }));
    await branchOff();
    here.project.write("test/support.dart", "// Always green now.");
    here.project.commit("Make it greener");
    const words = "Greener.\n\n```flows\naccount/sign_in: A green home\n```\n\nThanks!\n";
    here.project.write("about.md", words);
    const about = join(here.project.root, "about.md");
    const made = await run("build", "--complete", "--pull", "7", "--description", about);
    expect(made.out).toContain("1 flow changed unexpectedly, 1 flow changed as expected");
    expect((await list())[0]?.changes).toEqual({ changed: 1, new: 1, removed: 1, unexpected: 1 });

    const data = JSON.parse((await run("report", "7", "--json")).out);
    expect(data).toMatchObject({
      verdict: "unexpected",
      flows: [
        { id: "account/welcome", judgement: "unexpected" },
        { id: "account/sign_in", judgement: "expected", reason: "A green home" },
        { id: "checkout/payment_declined", judgement: "new" },
      ],
      reduced: [{ what: "file_edited", file: "test/support.dart" }],
    });

    // The report has one place in the description, however often it is written.
    const once = (await run("report", "7", "--description", about)).out;
    expect(once).toMatch(/^Greener[\s\S]*Thanks!\n\n<!-- golden-flows:start -->/);
    here.project.write("about.md", once);
    expect((await run("report", "7", "--description", about)).out).toBe(once);
    // And nothing in it is taken for a scope.
    await run("build", "--complete", "--pull", "7", "--description", about);
    expect(JSON.parse((await run("report", "7", "--json")).out)).toEqual(data);
    // Computing everything again gives the same report.
    await run("reindex");
    expect(JSON.parse((await run("report", "7", "--json")).out)).toEqual(data);
  });

  it("says when there is no such pull request or description", async () => {
    here.project.commit("One");
    expect((await run("report", "9")).error).toBe("The store has no pull request 9.");
    const missing = await run("build", "--pull", "9", "--description", "nowhere.md");
    expect(missing).toMatchObject({ code: 2, error: "nowhere.md can't be read." });
  });
});

const config = { project: "shop", title: "Corner Shop" };
