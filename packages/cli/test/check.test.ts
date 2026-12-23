import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readUnstable } from "@golden-flows/core";
import { FolderStore, readDocument } from "@golden-flows/store";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { declined, type SampleFlow, signIn, welcome } from "./sample.ts";
import { here, run } from "./terminal.ts";

// The recorder of these projects copies a folder that is part of the code.
const copy = 'cp -R recorded "$GOLDEN_FLOWS_OUT" && echo "only $GOLDEN_FLOWS_ONLY" >> runs.txt';

let outside: string;
beforeEach(() => {
  outside = mkdtempSync(join(tmpdir(), "golden-flows-outside-"));
  process.env["GOLDEN_FLOWS_CACHE"] = join(outside, "cache");
});
afterEach(() => {
  delete process.env["GOLDEN_FLOWS_CACHE"];
  rmSync(outside, { recursive: true, force: true });
});

const configure = (more: object = { record: copy }): void =>
  here.project.write(
    "golden-flows.json",
    JSON.stringify({ project: "shop", title: "Corner Shop", screens: ["lib/*"], ...more }),
  );

/** A shop on the main branch, and work on it that isn't committed. */
function work(before: SampleFlow[], after: SampleFlow[]): void {
  here.project.write(".gitignore", ".golden-flows-store/\nruns.txt\n");
  configure();
  here.project.record(before, "recorded");
  here.project.commit("Open the shop");
  here.project.git("checkout", "--quiet", "-b", "work");
  here.project.record(after, "recorded");
}

const runs = (): number =>
  readFileSync(join(here.project.root, "runs.txt"), "utf8").trimEnd().split("\n").length;

describe("check", () => {
  it("holds work that isn't committed against what was meant to change", async () => {
    work([signIn("blue"), welcome], [signIn("green"), welcome, declined]);
    const silent = await run("check");
    expect(silent.code).toBe(1);
    expect(silent.out).toContain("Changed, not declared (1)\n");
    expect(silent.out).toContain("  - Sign in, account/sign_in: 1 screen changed");
    expect(silent.out).toContain("Say what is meant to change: --scope");

    const said = await run("check", "--scope", "account/sign_in: A green home");
    expect(said).toMatchObject({ code: 0 });
    expect(said.out).toContain("1 flow changed as expected, 1 flow added.");
    expect(said.out).toContain("1 screen changed. A green home");

    const wrong = await run("check", "--scope", "none", "--json");
    expect(wrong.code).toBe(1);
    expect(JSON.parse(wrong.out)).toMatchObject({ verdict: "unexpected" });
    // The older side was recorded once, somewhere else, and the repo has no trace of it.
    expect(runs()).toBe(3);
    expect(here.project.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  it("sees files that git doesn't know yet", async () => {
    work([welcome], [welcome]);
    here.project.write("lib/welcome.dart", "// New");
    const { code, out } = await run("check");
    expect(code).toBe(0);
    expect(out).toContain("No flow changed, although screen code did.");
    expect(out).toContain("lib/welcome.dart");
  });

  it("can look at a few flows, whatever the recorder does", async () => {
    work([signIn("blue"), welcome], [signIn("green")]);
    const some = await run("check", "--only", "account/welcome,checkout/*", "--scope", "none");
    expect(some.out).toContain("account/welcome: removed");
    expect(some.out).not.toContain("account/sign_in");
    expect(readFileSync(join(here.project.root, "runs.txt"), "utf8")).toContain("account/welcome,");
  });

  it("draws what is different", async () => {
    work([signIn("blue"), welcome], [signIn("green"), declined]);
    const sheets = join(outside, "sheets");
    const { out } = await run("check", "--sheet", sheets);
    expect(out).toContain("account.sign_in.sheet.png: 2. home");
    expect(readdirSync(sheets).sort()).toEqual([
      "account.sign_in.sheet.png",
      "account.welcome.sheet.png",
      "checkout.payment_declined.sheet.png",
    ]);
    // One screen of 60 by 130 above the other, with space around them.
    const sheet = PNG.sync.read(readFileSync(join(sheets, "account.sign_in.sheet.png")));
    expect([sheet.width, sheet.height]).toEqual([108, 332]);
    const at = (x: number, y: number) => [...sheet.data.subarray((y * 108 + x) * 4).subarray(0, 3)];
    expect(at(50, 90)).toEqual([60, 100, 220]);
    expect(at(50, 240)).toEqual([40, 140, 90]);
    expect(at(19, 90)).toEqual([217, 48, 37]);

    // A difference that is gone has no picture anymore.
    here.project.record([signIn("blue"), welcome], "recorded");
    expect((await run("check", "--sheet", sheets)).code).toBe(0);
    expect(readdirSync(sheets)).toEqual([]);
  });

  it("says when a flow failed, and doesn't call it removed", async () => {
    work([signIn(), welcome], [signIn()]);
    configure({ record: `${copy}; echo "welcome broke"; exit 1` });
    const { code, out } = await run("check", "--scope", "none");
    expect(code).toBe(1);
    expect(out).toContain("was not recorded this time");
    expect(out).toContain("Not every flow ran to its end:\nwelcome broke");
  });

  it("shows why a new flow failed, not the calls that led there", async () => {
    work([signIn()], [signIn()]);
    const said = ['The name "sign-in" is wrong:', "use lowercase letters."];
    const calls = Array.from({ length: 200 }, (_, at) => `#${at}      call (file.dart:${at}:1)`);
    here.project.write(
      "said.txt",
      ["00:01 +4: Sign in", ...said, ...calls, "Some failed."].join("\n"),
    );
    configure({ record: `${copy}; cat said.txt; exit 1` });
    const { code, out } = await run("check", "--scope", "account/sign_in_failed: It says why");
    expect(code).toBe(1);
    expect(out).toContain("Not every flow ran to its end");
    expect(out).toContain([...said, "Some failed."].join("\n"));
    expect(out).not.toMatch(/#1 |no screen shows it/);
  });

  it("starts from nothing when the project had no flows yet", async () => {
    rmSync(join(here.project.root, "golden-flows.json"));
    here.project.commit("Before Golden Flows");
    configure();
    here.project.record([welcome], "recorded");
    const { code, out } = await run("check");
    expect(out).toContain("1 flow added.");
    expect(code).toBe(0);
  });

  it("says what is missing", async () => {
    configure({});
    here.project.commit("One");
    expect(await run("check")).toMatchObject({ code: 2 });
    expect((await run("check")).error).toContain('"record": "flutter test --tags flow"');
    configure({ record: "echo no luck; exit 3" });
    expect((await run("check")).error).toMatch(/No flow was recorded\.[\s\S]*no luck$/);
    configure();
    here.project.record([welcome], "recorded");
    expect((await run("check", "--since", "nowhere")).error).toContain("Git doesn't know");
    expect((await run("check", "--scope", "All of it")).error).toContain('"All of it" is not');
    const both = await run("check", "--scope", "none", "--description", "about.md");
    expect(both.error).toContain("either --scope or --description");
    configure({ record: copy, setup: "echo offline; exit 1" });
    expect((await run("check")).error).toContain("failed at");
  });
});

it("draws the narrowest screen as well as the default one", async () => {
  work([signIn("blue")], [signIn("red")]);
  const tablet = (home: "blue" | "red") => ({ ...signIn(home), variant: "tablet" });
  const both = (home: "blue" | "red") => {
    here.project.record([{ ...signIn(home), variant: "phone" }, tablet(home)], "recorded");
    const bundle = join(here.project.root, "recorded/bundle.json");
    const made = JSON.parse(readFileSync(bundle, "utf8"));
    here.project.write(
      "recorded/bundle.json",
      JSON.stringify({ ...made, defaultVariant: "tablet" }),
    );
  };
  here.project.git("checkout", "--quiet", "-f", "main");
  both("blue");
  here.project.commit("Large screens first");
  here.project.git("checkout", "--quiet", "-B", "work");
  both("red");
  const sheets = join(outside, "sheets");
  await run("check", "--sheet", sheets);
  expect(readdirSync(sheets).sort()).toEqual([
    "account.sign_in.phone.sheet.png",
    "account.sign_in.sheet.png",
  ]);

  await run("check", "--sheet", sheets, "--variant", "phone");
  expect(readdirSync(sheets)).toEqual(["account.sign_in.phone.sheet.png"]);
  const wrong = await run("check", "--sheet", sheets, "--variant", "watch");
  expect(wrong).toMatchObject({ code: 2 });
  expect(wrong.error).toContain(
    'No variant is called "watch". There are: phone, phone-dark, tablet.',
  );
});

describe("stable", () => {
  it("names the flows that come out differently, and reports set them apart", async () => {
    work([signIn("blue"), welcome], [signIn("blue"), welcome]);
    expect((await run("stable")).out).toBe("2 recorded flows, 2 times: all the same.");

    // Another color every second time.
    here.project.record([signIn("green"), welcome], "other");
    const other = 'cp -R other "$GOLDEN_FLOWS_OUT"; rm -r flip';
    configure({ record: `if [ -d flip ]; then ${other}; else mkdir flip; ${copy}; fi` });
    const { code, out } = await run("stable", "--times", "4", "--remember");
    expect(code).toBe(1);
    expect(out).toBe(
      "1 flow came out differently with the same code:\n  - account/sign_in phone, home: in 2 of 3",
    );
    const store = new FolderStore(join(here.project.root, ".golden-flows-store"));
    const known = await readDocument(store, "refs/unstable.json", readUnstable);
    expect(known).toMatchObject({ times: 4, flows: ["account/sign_in"] });

    configure();
    here.project.record([signIn("red"), welcome], "recorded");
    const checked = await run("check", "--scope", "none");
    expect(checked.code).toBe(0);
    expect(checked.out).toContain("No flow changed, apart from 1 unstable one.");
  });

  it("compares recordings that were made elsewhere", async () => {
    here.project.commit("Open the shop");
    const one = here.project.record([signIn("blue"), welcome], "one");
    const two = here.project.record([signIn("blue"), welcome], "two");
    const three = here.project.record([signIn("red"), welcome], "three");
    expect((await run("stable", one, two)).out).toBe("2 recorded flows, 2 times: all the same.");
    const { code, out } = await run("stable", one, two, three, "--remember");
    expect([code, out]).toEqual([1, expect.stringContaining("home: in 1 of 2")]);
    expect((await run("stable", one)).error).toContain("can't differ from itself");
  });

  it("needs two whole recordings", async () => {
    work([welcome], [welcome]);
    expect((await run("stable", "--times", "1")).error).toContain("can't differ from itself");
    const some = await run("stable", "--remember", "--only", "account/*");
    expect(some.error).toContain("--remember needs every flow");
    configure({ record: "exit 1" });
    expect((await run("stable")).error).toContain("Recording 1 of 2 failed");
  });
});
