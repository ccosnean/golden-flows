import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { BucketStore, FolderStore, type Store } from "@golden-flows/store";
import { exit, Failure } from "./failure.ts";

/** A token is good for an hour. This is a good while before that. */
const TOKEN_MS = 30 * 60_000;

/** The store at `address`: a bucket, or a folder as seen from the project. */
export function openStore(root: string, address: string): Store {
  if (!address.startsWith("gs://")) return new FolderStore(resolve(root, address));
  // What Google's own libraries go by too.
  const server = process.env["STORAGE_EMULATOR_HOST"];
  if (server) return new BucketStore({ address, server, token: async () => "emulator" });
  return new BucketStore({ address, token: accessToken() });
}

/** Gives the token someone set, or else asks gcloud for one. */
function accessToken(): () => Promise<string> {
  let made: { readonly token: Promise<string>; readonly at: number } | undefined;
  return () => {
    const given = process.env["GOLDEN_FLOWS_TOKEN"];
    if (given) return Promise.resolve(given);
    if (made === undefined || Date.now() - made.at > TOKEN_MS) {
      made = { token: fromGcloud(), at: Date.now() };
    }
    return made.token;
  };
}

async function fromGcloud(): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)("gcloud", ["auth", "print-access-token"]);
    return stdout.trim();
  } catch {
    throw new Failure(
      "A bucket needs an access token. Set GOLDEN_FLOWS_TOKEN, or sign in: gcloud auth login",
      exit.usage,
    );
  }
}
