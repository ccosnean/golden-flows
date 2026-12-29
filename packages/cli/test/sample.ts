// A small project in a temporary folder, with git and recordings, for the tests.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Flow, Step } from "@goldenflows/core";
import { PNG } from "pngjs";

type Color = readonly [red: number, green: number, blue: number];

export const colors = {
  white: [250, 250, 250],
  blue: [60, 100, 220],
  green: [40, 140, 90],
  red: [210, 60, 50],
} satisfies Record<string, Color>;

export function picture(color: keyof typeof colors, width = 60, height = 130): Buffer {
  const png = new PNG({ width, height });
  for (let at = 0; at < png.data.length; at += 4) png.data.set([...colors[color], 255], at);
  return PNG.sync.write(png);
}

export type SampleStep = Omit<Step, "image" | "action"> & {
  readonly color: keyof typeof colors;
  readonly action?: Step["action"];
};

export type SampleFlow = Omit<Flow, "schema" | "steps"> & { readonly steps: readonly SampleStep[] };

/** What flows can be recorded in. A dark tablet isn't one of them. */
const variants = {
  phone: { screen: "phone", theme: "light" },
  "phone-dark": { screen: "phone", theme: "dark" },
  tablet: { screen: "tablet", theme: "light" },
} as const;

export class SampleProject {
  readonly root = realpathSync(mkdtempSync(join(tmpdir(), "goldenflows-test-")));
  #day = 0;

  constructor(config: object = {}) {
    this.write(
      "goldenflows.json",
      JSON.stringify({ project: "shop", title: "Corner Shop", ...config }),
    );
    this.write(".gitignore", ".goldenflows/recording/\n.goldenflows/store/\n");
    this.git("init", "--quiet", "--initial-branch=main");
  }

  write(path: string, content: string | Buffer): void {
    const file = join(this.root, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  }

  git(...args: string[]): string {
    const date = `2026-03-${String(this.#day + 1).padStart(2, "0")}T10:00:00Z`;
    const person = { NAME: "Robin", EMAIL: "robin@example.com", DATE: date };
    const env = Object.entries(person).flatMap(([key, value]) => [
      [`GIT_AUTHOR_${key}`, value],
      [`GIT_COMMITTER_${key}`, value],
    ]);
    // Without the settings of whoever runs the tests: signing, hooks, names.
    const own = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    return execFileSync("git", args, {
      cwd: this.root,
      env: { ...process.env, ...Object.fromEntries(env), ...own },
      encoding: "utf8",
    }).trim();
  }

  /** Commits everything, a day after the commit before. */
  commit(message: string): string {
    this.#day++;
    this.git("add", "--all");
    this.git("commit", "--quiet", "--allow-empty", "--message", message);
    return this.git("rev-parse", "HEAD");
  }

  /** Writes a recording, in the place of the one before. */
  record(flows: readonly SampleFlow[], folder = ".goldenflows/recording"): string {
    rmSync(join(this.root, folder), { recursive: true, force: true });
    this.write(
      `${folder}/bundle.json`,
      JSON.stringify({
        schema: 2,
        sdk: { name: "test", version: "1" },
        renderer: { family: "linux/test", versions: { test: "1" } },
        axes: [
          {
            id: "screen",
            options: [
              { id: "phone", width: 60, height: 130 },
              { id: "tablet", title: "Large tablet", width: 120, height: 160 },
            ],
          },
          {
            id: "theme",
            options: [
              { id: "light", theme: "light" },
              { id: "dark", theme: "dark" },
            ],
          },
        ],
        variants: Object.fromEntries(
          Object.entries(variants).map(([name, options]) => [
            name,
            {
              ...(options.screen === "phone"
                ? { width: 60, height: 130 }
                : { width: 120, height: 160 }),
              density: 1,
              theme: options.theme,
              options,
            },
          ]),
        ),
        defaultVariant: "phone",
      }),
    );
    for (const flow of flows) {
      const variant = flow.variant === undefined ? "" : `/${flow.variant}`;
      this.writeFlow(`${folder}/${flow.feature}/${flow.name}${variant}`, flow);
    }
    return join(this.root, folder);
  }

  writeFlow(folder: string, { steps, ...flow }: SampleFlow): void {
    const written = steps.map(({ color, ...step }, index) => {
      const image = `${String(index + 1).padStart(2, "0")}_${step.name}.png`;
      this.write(`${folder}/${image}`, picture(color));
      return { ...step, image };
    });
    this.write(`${folder}/flow.json`, JSON.stringify({ schema: 2, ...flow, steps: written }));
  }

  remove(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}

const next = (target: string): NonNullable<Step["action"]> => ({
  text: `Tap “${target}”`,
  type: "tap",
  target,
  hotspot: { x: 0.2, y: 0.8, width: 0.6, height: 0.1 },
});

export const signIn = (home: keyof typeof colors = "blue"): SampleFlow => ({
  feature: "account",
  name: "sign_in",
  title: "Sign in",
  kind: "happy",
  conditions: { account: "verified" },
  tags: ["otp"],
  entry: "Open the app",
  steps: [
    { name: "empty_form", color: "white", action: next("Continue") },
    { name: "home", color: home },
  ],
});

export const declined: SampleFlow = {
  feature: "checkout",
  name: "payment_declined",
  title: "Pay: the card is declined",
  kind: "unhappy",
  flags: { pay_later: true },
  tags: ["payment", "rejected"],
  outcome: "Nothing is charged.",
  steps: [
    { name: "cart", color: "white", action: next("Pay") },
    { name: "refused", color: "red", problem: { text: "No reason is given" } },
  ],
};

export const welcome: SampleFlow = {
  feature: "account",
  name: "welcome",
  title: "Welcome",
  kind: "happy",
  steps: [{ name: "welcome", color: "green" }],
};

export const payLater: SampleFlow = {
  feature: "checkout",
  name: "pay_later",
  title: "Pay in 30 days",
  kind: "happy",
  steps: [{ name: "paid_later", color: "green" }],
};
