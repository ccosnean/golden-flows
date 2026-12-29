import { existsSync } from "node:fs";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Index } from "@goldenflows/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { build } from "../src/commands/build.ts";
import { serve } from "../src/commands/serve.ts";
import { openProject } from "../src/project.ts";
import { folderViewer } from "../src/viewer.ts";
import { SampleProject, signIn, welcome } from "./sample.ts";

let project: SampleProject;
let server: Server;

beforeEach(async () => {
  project = new SampleProject();
  project.write("viewer/index.html", "<p>The viewer</p>");
  project.write("viewer/assets/app.js", "1");
  ({ server } = await serve(await openProject(project.root), {
    viewer: await folderViewer(join(project.root, "viewer")),
    port: 0,
  }));
});
afterEach(() => {
  server.close();
  project.remove();
  vi.restoreAllMocks();
});

interface Answer {
  readonly status: number | undefined;
  readonly body: string;
  readonly cache: string | undefined;
  readonly policy: unknown;
}

/** Not `fetch`: it cleans addresses and doesn't let the host be set. */
function get(path: string, options: { host?: string; method?: string } = {}): Promise<Answer> {
  const { port } = server.address() as AddressInfo;
  return new Promise((done, failed) => {
    const headers = { host: options.host ?? "localhost" };
    request(
      { port, host: "127.0.0.1", path, method: options.method ?? "GET", headers },
      (response) => {
        let body = "";
        response.on("data", (chunk: Buffer) => {
          body += chunk.toString();
        });
        response.on("end", () =>
          done({
            status: response.statusCode,
            body,
            cache: response.headers["cache-control"],
            policy: response.headers["content-security-policy"],
          }),
        );
      },
    )
      .on("error", failed)
      .end();
  });
}

const index = async (): Promise<Index> => JSON.parse((await get("/data/index/main.json")).body);

async function publish(...flows: Parameters<SampleProject["record"]>[0]): Promise<void> {
  const recording = project.record(flows);
  await build(await openProject(project.root), {
    recordings: [recording],
    commit: "HEAD",
    complete: true,
  });
}

it("serves the viewer and what it reads, and nothing else", async () => {
  project.commit("One");
  await publish(signIn());
  expect(await get("/")).toMatchObject({
    status: 200,
    body: "<p>The viewer</p>",
    cache: "no-cache",
  });
  expect((await get("/")).policy).toContain("default-src 'none'");
  expect((await get("/assets/app.js")).cache).toContain("immutable");
  const [flow] = (await index()).flows;
  const picture = flow?.variants["phone"]?.cover[0];
  expect(await get(`/data/objects/${picture}`)).toMatchObject({ status: 200 });

  for (const path of ["/data/refs/main.json", "/data/objects/x.json", "/missing.js", "/viewer"]) {
    expect((await get(path)).status, path).toBe(404);
  }
  for (const path of ["/%2e%2e%2fgoldenflows.json", "/..%2f..%2fetc/passwd", "/%zz", "/a%00b"]) {
    expect((await get(path)).status, path).toBeGreaterThanOrEqual(400);
  }
  expect((await get("/", { method: "POST" })).status).toBe(405);
  // Another site that points its name at this computer.
  expect((await get("/data/index/main.json", { host: "evil.example" })).status).toBe(403);
});

it("shows a new recording as a draft without storing it", async () => {
  project.commit("One (#1)");
  await publish(signIn("blue"), welcome);
  expect((await index()).versions.map(({ label }) => label)).toEqual(["#1"]);

  project.record([signIn("green")]);
  const drafted = await index();
  expect(drafted.versions.map(({ label }) => label)).toEqual(["#1", "Draft"]);
  // Only one flow was recorded again, which says nothing about the other.
  expect(drafted.flows.some((flow) => flow.removed)).toBe(false);
  expect(drafted.flows[0]?.variants["phone"]?.versions).toEqual([0, 1]);

  project.record([signIn("blue"), welcome]);
  expect((await index()).versions).toHaveLength(1);
});

it("works for a project that never built anything", async () => {
  expect((await get("/data/index/main.json")).status).toBe(404);
  project.record([signIn()]);
  expect((await index()).versions).toMatchObject([{ label: "Draft", draft: true }]);
  expect(existsSync(join(project.root, ".goldenflows/store"))).toBe(false);
});

it("leaves out a broken recording and says why", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  project.commit("One");
  await publish(signIn());
  project.write(".goldenflows/recording/account/sign_in/flow.json", "{");
  expect((await index()).versions).toHaveLength(1);
  expect(error).toHaveBeenCalledWith(expect.stringContaining("flow.json is not JSON"));
});

it("says what is wrong when the store is damaged", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  project.commit("One");
  await publish(signIn());
  project.write(".goldenflows/store/refs/main.json", "{");
  project.record([signIn("red")]);
  const answer = await get("/data/index/main.json");
  expect(answer.status).toBe(500);
  expect(answer.body).toContain("refs/main.json in the store is not JSON");
});

it("needs a free port and a viewer that is built", async () => {
  const { port } = server.address() as AddressInfo;
  const opened = await openProject(project.root);
  const viewer = await folderViewer(join(project.root, "viewer"));
  await expect(serve(opened, { viewer, port })).rejects.toThrow("--port");
  await expect(folderViewer(project.root)).rejects.toThrow("not built");
});
