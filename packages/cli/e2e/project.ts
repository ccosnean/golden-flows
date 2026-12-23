import type { Server } from "node:http";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base } from "@playwright/test";
import { build } from "../src/commands/build.ts";
import { buildPull } from "../src/commands/pull.ts";
import { serve } from "../src/commands/serve.ts";
import { openProject } from "../src/project.ts";
import { folderViewer } from "../src/viewer.ts";
import {
  declined,
  payLater,
  type SampleFlow,
  SampleProject,
  signIn,
  welcome,
} from "../test/sample.ts";

export interface Served {
  readonly url: string;
  readonly project: SampleProject;
}

const viewer = dirname(fileURLToPath(import.meta.resolve("@golden-flows/viewer")));

/** A project with three versions and an open pull request that left at the second, served the way a person would open it. */
export const test = base.extend<{ quiet: undefined }, { served: Served }>({
  // Nothing may fail quietly: no error in the console, and nothing the security policy refuses.
  quiet: [
    async ({ page }, use) => {
      page.on("pageerror", (error) => {
        throw error;
      });
      page.on("console", (message) => {
        // What the browser says about a missing file, and React about an error the page then shows.
        const expected = /^(Failed to load resource|DataError)/.test(message.text());
        if (message.type() === "error" && !expected) throw new Error(message.text());
      });
      await use(undefined);
    },
    { auto: true },
  ],
  served: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs from it
    async ({}, use) => {
      const project = new SampleProject({ url: "https://github.com/example/shop" });
      const publish = async (message: string, flows: SampleFlow[]): Promise<void> => {
        project.commit(message);
        const recording = project.record(flows);
        const opened = await openProject(project.root);
        await build(opened, { recordings: [recording], commit: "HEAD", complete: true });
      };
      const others: SampleFlow[] = ["phone-dark", "tablet"].map((variant) => ({
        ...signIn("red"),
        variant,
      }));
      await publish("Open the shop (#1)", [signIn("blue"), ...others, welcome]);
      await publish("A green home (#2)", [signIn("green"), ...others, welcome, declined]);
      project.git("checkout", "--quiet", "-b", "later");
      project.write(".github/workflows/flows.yml", "on: workflow_dispatch");
      project.commit("Pay in 30 days");
      await buildPull(await openProject(project.root), {
        // It changes one flow, adds one and removes one.
        recordings: [project.record([signIn("red"), ...others, declined, payLater])],
        commit: "HEAD",
        complete: true,
        number: 4,
        description: "```flows\naccount/sign_in: A red home\n```",
      });
      project.git("checkout", "--quiet", "main");
      await publish("No more welcome (#3)", [signIn("green"), ...others, declined]);
      let server: Server | undefined;
      try {
        const started = await serve(await openProject(project.root), {
          viewer: await folderViewer(viewer),
          port: 0,
        });
        server = started.server;
        await use({ url: started.url, project });
      } finally {
        server?.close();
        project.remove();
      }
    },
    { scope: "worker" },
  ],
});

export { expect } from "@playwright/test";
