import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { FolderStore } from "@golden-flows/store";
import { afterEach, beforeEach, expect, it } from "vitest";
import { checkClosed } from "../src/closed.ts";
import { openStore } from "../src/open_store.ts";

let server: Server;
let site: string;
let answers: (path: string) => number;
beforeEach(async () => {
  server = createServer((request, response) => {
    response.writeHead(answers(request.url ?? ""), { Location: "/login" }).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/shop`;
});
afterEach(() => {
  server.close();
});

const project = (where: { site?: string }, store = openStore("/", "gs://flows/shop")) => ({
  root: "/",
  recording: "/",
  store,
  config: { project: "shop", title: "Shop", ...where },
});

it("is fine with a site that asks for a login, itself or somewhere else", async () => {
  for (const status of [401, 403, 302]) {
    answers = () => status;
    await expect(checkClosed(project({ site }))).resolves.toBeUndefined();
  }
});

it("fails when the page or the data is open", async () => {
  answers = () => 200;
  await expect(checkClosed(project({ site }))).rejects.toThrow("/shop/ is open");
  answers = (path) => (path.includes("/data/") ? 200 : 401);
  await expect(checkClosed(project({ site }))).rejects.toThrow("data/index/main.json is open");
});

it("says when nobody answers", async () => {
  server.close();
  await expect(checkClosed(project({ site }))).rejects.toThrow("can't be reached");
});

it("has nothing to check without a site, or when nothing was published", async () => {
  answers = () => 200;
  await expect(checkClosed(project({}))).resolves.toBeUndefined();
  await expect(checkClosed(project({ site }, new FolderStore("/x")))).resolves.toBeUndefined();
});
