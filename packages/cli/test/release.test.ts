import { describe, expect, it } from "vitest";
import { signIn } from "./sample.ts";
import { here, index, run } from "./terminal.ts";

describe("release", () => {
  it("shows a tag on the newest build it contains", async () => {
    here.project.commit("One");
    here.project.record([signIn()]);
    await run("build", "--complete");
    here.project.commit("Nothing to see");
    here.project.git("tag", "v1.0.0");
    expect((await run("release", "v1.0.0", "--live")).code).toBe(0);
    expect((await index()).versions[0]).toMatchObject({ label: "v1.0.0", live: true });
  });

  it("says so when nothing was built before the tag", async () => {
    here.project.commit("One");
    here.project.git("tag", "v0");
    expect((await run("release", "v0")).error).toContain("No build was made of v0");
    expect((await run("release", "v9")).error).toContain("git fetch --tags");
  });

  it("knows the live ones by the patterns of the project", async () => {
    here.project.write(
      "golden-flows.json",
      JSON.stringify({ project: "shop", title: "Shop", live: ["production/*"] }),
    );
    here.project.commit("One");
    here.project.record([signIn()]);
    await run("build", "--complete");
    for (const tag of ["production/1.0.0", "staging/1.0.1"]) {
      here.project.git("tag", tag);
      expect((await run("release", tag)).code).toBe(0);
    }
    expect((await index()).versions[0]).toMatchObject({ label: "production/1.0.0", live: true });
  });
});
