// Short ways to write flows and builds in tests.
import type { Build, Flow, Step, StoredBuild } from "./types.ts";

export const sha = (seed: string): string =>
  Array.from(seed, (letter) => letter.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("")
    .padEnd(64, "0")
    .slice(0, 64);

export const commitOf = (name: string): string => sha(name).slice(0, 40);

/** `step("home", "red", "Tap “Next”")`: a screen, what its picture looks like, its action. */
export function step(name: string, look: string, action?: string): Step {
  return {
    name,
    image: `${sha(`file ${look}`)}.png`,
    picture: { width: 10, height: 20, pixels: sha(look) },
    ...(action !== undefined && { action: { text: action } }),
  };
}

export function flow(steps: Step[], more: Partial<Flow> = {}): Flow {
  return {
    schema: 2,
    feature: "account",
    name: "sign_in",
    title: "Sign in",
    kind: "happy",
    steps,
    ...more,
  };
}

/** Keeps documents under a made-up SHA-256, as a store would. */
export class Documents {
  readonly #flows = new Map<string, Flow>();

  add(document: Flow): string {
    const id = sha(`doc ${this.#flows.size}`);
    for (const [known, other] of this.#flows) {
      if (JSON.stringify(other) === JSON.stringify(document)) return known;
    }
    this.#flows.set(id, document);
    return id;
  }

  readonly get = (id: string): Flow => {
    const found = this.#flows.get(id);
    if (found === undefined) throw new Error(`No document ${id}`);
    return found;
  };

  /** A build named after its commit. Every flow is recorded in the variant `phone`. */
  build(
    commit: string,
    ancestors: string[],
    flows: Flow[],
    more: Partial<Build> & { complete?: boolean } = {},
  ): StoredBuild {
    const { complete = true, ...rest } = more;
    const build: Build = {
      schema: 2,
      project: "shop",
      created: "2026-01-01T10:00:00Z",
      commit: { sha: commitOf(commit), date: "2026-01-01T09:00:00Z", message: `Commit ${commit}` },
      ancestors: ancestors.map(commitOf),
      sdk: { name: "test", version: "1" },
      renderer: { family: "linux/test", versions: { test: "1" } },
      variants: { phone: { width: 10, height: 20, density: 1 } },
      defaultVariant: "phone",
      coverage: [{ variant: "phone", complete }],
      flows: Object.fromEntries(
        flows.map((document) => [
          `${document.feature}/${document.name}`,
          { phone: this.add(document) },
        ]),
      ),
      ...rest,
    };
    return { id: sha(`build ${commit} ${build.created}`), build };
  }
}

/** What a build has when flows are recorded on a phone and a tablet. */
export const twoScreens = {
  axes: [
    {
      id: "screen",
      options: [
        { id: "phone", width: 10, height: 20 },
        { id: "tablet", width: 20, height: 20 },
      ],
    },
  ],
  variants: {
    phone: { width: 10, height: 20, density: 1, options: { screen: "phone" } },
    tablet: { width: 20, height: 20, density: 1, options: { screen: "tablet" } },
  },
} satisfies Partial<Build>;
