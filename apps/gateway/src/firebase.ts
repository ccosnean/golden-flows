import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BucketStore } from "@golden-flows/store";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { onRequest } from "firebase-functions/v2/https";
import { createGateway } from "./app.ts";
import { files } from "./files.ts";
import type { Settings } from "./settings.ts";

// `deploy/firebase` writes this next to the function.
const settings = JSON.parse(
  readFileSync(join(import.meta.dirname, "settings.json"), "utf8"),
) as Settings;

initializeApp();
const emulator = process.env["STORAGE_EMULATOR_HOST"];
const credential = applicationDefault();
const bucket = new BucketStore({
  address: `gs://${settings.bucket}`,
  token: async () => (emulator ? "emulator" : (await credential.getAccessToken()).access_token),
  ...(emulator && { server: emulator }),
});

/** The list of projects is read again after this long. */
const PROJECTS_MS = 60_000;
let known: { readonly at: number; readonly projects: Promise<string[]> } | undefined;

const handle = createGateway({
  auth: getAuth(),
  domains: settings.domains,
  read: (path) => bucket.read(path),
  projects: () => {
    if (known === undefined || Date.now() - known.at > PROJECTS_MS) {
      known = { at: Date.now(), projects: bucket.folders() };
      known.projects.catch(() => {
        known = undefined;
      });
    }
    return known.projects;
  },
  viewer: files(join(import.meta.dirname, "viewer")),
  login: files(join(import.meta.dirname, "login")),
  loginPolicy: settings.loginPolicy,
});

/**
 * Anyone can call it, because Firebase Hosting does so for everyone. It decides itself who gets what,
 * so its own address is as closed as the site.
 */
export const site = onRequest(
  {
    region: settings.region,
    memory: "512MiB",
    concurrency: 80,
    maxInstances: 5,
    timeoutSeconds: 60,
    invoker: "public",
  },
  async (request, response) => {
    const { method, rawBody } = request;
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }
    const hasBody = method !== "GET" && method !== "HEAD";
    let answer: Response;
    try {
      answer = await handle(
        new Request(new URL(request.originalUrl, "http://gateway"), {
          method,
          headers,
          ...(hasBody && { body: rawBody as Uint8Array<ArrayBuffer> }),
        }),
      );
    } catch (error) {
      console.error(error);
      response.status(500).json({ error: "The site has a problem. Its log says which." });
      return;
    }
    response.status(answer.status);
    for (const [name, value] of answer.headers) response.setHeader(name, value);
    response.end(Buffer.from(await answer.arrayBuffer()));
  },
);
