import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { Config } from "@golden-flows/core";
import { BucketStore, FolderStore, KeptStore, SiteStore, type Store } from "@golden-flows/store";
import { exit, Failure } from "./failure.ts";

/** A token is good for an hour. This is a good while before that. */
const TOKEN_MS = 30 * 60_000;

/**
 * Where a project keeps its builds: the address that was asked for, else the site when there is a key
 * for it, else what its golden-flows.json names.
 */
export function storeAddress(
  { site, store }: Pick<Config, "site" | "store">,
  asked: string | undefined,
): string {
  if (asked !== undefined) return asked;
  const key = process.env["GOLDEN_FLOWS_API_KEY"];
  if (key === undefined) return store ?? ".golden-flows-store";
  // In a workflow this is a secret that nobody made. Publishing to a folder there would look fine.
  if (key === "") {
    throw new Failure(
      "GOLDEN_FLOWS_API_KEY is empty. Generate a key in the settings of the project on the site, and keep it " +
        "as a secret of the repository with this name.",
      exit.usage,
    );
  }
  if (site === undefined) {
    throw new Failure(
      'There is a key in GOLDEN_FLOWS_API_KEY, but golden-flows.json has no "site" to use it for. Add the ' +
        'address of the project: "site": "https://<site>/<project>/"',
      exit.usage,
    );
  }
  return site;
}

/** The store at `address`: a site, a bucket, or a folder as seen from the project. */
export function openStore(root: string, address: string): Store {
  if (/^https?:/.test(address)) {
    const key = process.env["GOLDEN_FLOWS_API_KEY"];
    if (key) return new KeptStore(new SiteStore({ address, key: key.trim() }));
    throw new Failure(
      `${address} needs a key in GOLDEN_FLOWS_API_KEY. Generate one in the settings of the project there.`,
      exit.usage,
    );
  }
  if (!address.startsWith("gs://")) return new FolderStore(resolve(root, address));
  // What Google's own libraries go by too.
  const server = process.env["STORAGE_EMULATOR_HOST"];
  if (server) {
    return new KeptStore(new BucketStore({ address, server, token: async () => "emulator" }));
  }
  return new KeptStore(new BucketStore({ address, token: accessToken() }));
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
