import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BucketStore } from "@golden-flows/store";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { onRequest } from "firebase-functions/v2/https";
import { createGateway, type GoogleAccount } from "./app.ts";
import { files } from "./files.ts";
import { Firestore } from "./firestore.ts";
import { readGoogleToken } from "./google.ts";
import type { Settings } from "./settings.ts";

// `deploy/firebase` writes this next to the function.
const settings = JSON.parse(
  readFileSync(join(import.meta.dirname, "settings.json"), "utf8"),
) as Settings;

initializeApp();
const emulator = process.env["STORAGE_EMULATOR_HOST"];
const firestoreEmulator = process.env["FIRESTORE_EMULATOR_HOST"];
const credential = applicationDefault();
const accessToken = async () => (await credential.getAccessToken()).access_token;
const bucket = new BucketStore({
  address: `gs://${settings.bucket}`,
  token: async () => (emulator ? "emulator" : accessToken()),
  ...(emulator && { server: emulator }),
});

const handle = createGateway({
  auth: {
    verifyIdToken: (token) => getAuth().verifyIdToken(token),
    account: async (uid) => {
      // Someone who isn't there is left out. Anything else that goes wrong is thrown.
      const [user] = (await getAuth().getUsers([{ uid }])).users;
      if (user === undefined || user.disabled) return undefined;
      return { uid, email: user.email, email_verified: user.emailVerified };
    },
  },
  // The Auth emulator signs nothing: its tokens are what they say.
  google: process.env["FIREBASE_AUTH_EMULATOR_HOST"]
    ? async (token) => JSON.parse(token) as GoogleAccount
    : (token) => readGoogleToken(token),
  documents: new Firestore({
    project: settings.project,
    // The emulator lets this one past the rules of the database, as Google does the function.
    token: async () => (firestoreEmulator ? "owner" : accessToken()),
    ...(firestoreEmulator && { server: `http://${firestoreEmulator}` }),
  }),
  files: bucket,
  // Tests don't wait a minute for a rule or a project.
  keepMs: firestoreEmulator ? 500 : 60_000,
  title: settings.title,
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
