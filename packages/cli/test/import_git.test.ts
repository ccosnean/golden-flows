import { describe, expect, it } from "vitest";
import { SampleProject, signIn } from "./sample.ts";
import { here, index, labels, run } from "./terminal.ts";

describe("import-git", () => {
  const committed = {
    committed: {
      folder: "test/flows",
      renderer: "macos/flutter-test",
      variant: { width: 60, height: 130, density: 1 },
    },
  };
  const place = "test/flows/account/goldens/sign_in";

  it("makes a build of each commit that changed the pictures, the same each time", async () => {
    here.project.remove();
    here.project = new SampleProject(committed);
    here.project.commit("Before any flow");
    here.project.writeFlow(place, signIn("blue"));
    here.project.write("test/flows/account/goldens/old_flow/01_home.png", "from before flow.json");
    here.project.commit("One (#1)");
    here.project.commit("Nothing to see");
    here.project.git("tag", "v1.0.0");
    here.project.writeFlow(place, signIn("green"));
    here.project.commit("Two (#2)");

    const first = await run("import-git");
    expect(first.out).toContain("Imported 1 flow in 2 versions. 1 release.");
    expect(first.out).toContain("1 recording from before flow.json");
    expect(await labels()).toEqual(["v1.0.0", "#2"]);
    const before = JSON.stringify(await index());
    await run("import-git");
    expect(JSON.stringify(await index())).toBe(before);
  });

  it("shows a release from its own branch where that left the main line", async () => {
    here.project.remove();
    here.project = new SampleProject(committed);
    here.project.writeFlow(place, signIn("blue"));
    here.project.commit("One (#1)");
    here.project.git("checkout", "--quiet", "-b", "release");
    here.project.commit("Fix on the release branch");
    here.project.git("tag", "--annotate", "v1.0.1", "--message", "Release");
    here.project.git(
      "tag",
      "not-a-commit",
      here.project.git("rev-parse", "HEAD:golden-flows.json"),
    );
    here.project.git("checkout", "--quiet", "main");
    here.project.writeFlow(place, signIn("green"));
    here.project.commit("Two (#2)");
    expect((await run("import-git")).out).toContain("1 release.");
    expect(await labels()).toEqual(["v1.0.1", "#2"]);
  });

  it("names the commit that has a broken flow", async () => {
    here.project.remove();
    here.project = new SampleProject(committed);
    here.project.write(`${place}/flow.json`, "{");
    const broken = here.project.commit("Broken");
    expect((await run("import-git")).error).toContain(`account/sign_in at ${broken.slice(0, 7)}`);
    here.project.write(`${place}/flow.json`, '{"schema":2}');
    here.project.commit("Still broken");
    expect((await run("import-git", "--last", "1")).error).toContain("$: feature is missing");
  });

  it("can take only the newest changes", async () => {
    here.project.remove();
    here.project = new SampleProject(committed);
    for (const color of ["blue", "green", "red"] as const) {
      here.project.writeFlow(place, signIn(color));
      here.project.commit(`Make it ${color}`);
    }
    expect((await run("import-git", "--last", "2")).out).toContain("in 2 versions");
    expect((await run("import-git", "--last", "two")).code).toBe(2);
  });

  it("needs to know where the pictures are", async () => {
    here.project.commit("One");
    expect(await run("import-git")).toMatchObject({ code: 2 });
    here.project.remove();
    here.project = new SampleProject(committed);
    here.project.commit("One");
    expect((await run("import-git")).error).toContain("Git has no flows");
  });
});
