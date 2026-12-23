import { setTimeout as wait } from "node:timers/promises";
import { checkPath, type Store, StoreError } from "./store.ts";

const GOOGLE = "https://storage.googleapis.com";
/** Tries of one request, when the other side is busy or the line breaks. */
const TRIES = 5;
/** Tries of an update, when others write the same file. */
const UPDATES = 20;
const TIMEOUT_MS = 60_000;

const types: Record<string, string> = {
  json: "application/json",
  png: "image/png",
  webp: "image/webp",
};

export interface BucketOptions {
  /** `gs://<bucket>` with an optional folder in it: `gs://flows/corner-shop`. */
  readonly address: string;
  /** An OAuth access token that may read and write the bucket. */
  readonly token: () => Promise<string>;
  /** Another server that speaks the same language: the emulator. */
  readonly server?: string;
  /** How long to wait before the second try. It doubles each time. */
  readonly pauseMs?: number;
}

/** A store in a Google Cloud Storage bucket, which Firebase Storage is too. */
export class BucketStore implements Store {
  readonly address: string;
  readonly #bucket: string;
  readonly #folder: string;
  readonly #options: BucketOptions;

  constructor(options: BucketOptions) {
    const [, bucket, folder = ""] =
      /^gs:\/\/([a-z0-9][a-z0-9._-]+[a-z0-9])(?:\/(.+?))?\/?$/.exec(options.address) ?? [];
    if (bucket === undefined) {
      throw new StoreError(`"${options.address}" is not a bucket: gs://<bucket>/<project>`);
    }
    if (folder !== "") checkPath(folder);
    this.address = options.address;
    this.#bucket = bucket;
    this.#folder = folder === "" ? "" : `${folder}/`;
    this.#options = options;
  }

  async read(path: string): Promise<Uint8Array | undefined> {
    const response = await this.#send("GET", `${this.#file(path)}?alt=media`, { missing: true });
    return response && new Uint8Array(await response.arrayBuffer());
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    await this.#put(path, content);
  }

  async has(path: string): Promise<boolean> {
    return (await this.#generation(path)) !== "0";
  }

  async list(prefix: string): Promise<string[]> {
    return (await this.#pages(prefix)).files;
  }

  /** The folders at the top: the projects, in a bucket that several share. */
  async folders(): Promise<string[]> {
    return (await this.#pages("", { delimiter: "/" })).folders.map((name) => name.slice(0, -1));
  }

  async #pages(
    prefix: string,
    more: Record<string, string> = {},
  ): Promise<{ files: string[]; folders: string[] }> {
    const files: string[] = [];
    const folders: string[] = [];
    const inside = (name: string): string => name.slice(this.#folder.length);
    let next: string | undefined;
    do {
      const query = new URLSearchParams({
        prefix: this.#folder + prefix,
        fields: "items(name),prefixes,nextPageToken",
        ...more,
        ...(next !== undefined && { pageToken: next }),
      });
      const response = await this.#send("GET", `/storage/v1/b/${this.#bucket}/o?${query}`);
      const page = (await response.json()) as {
        items?: { name: string }[];
        prefixes?: string[];
        nextPageToken?: string;
      };
      files.push(...(page.items ?? []).map(({ name }) => inside(name)));
      folders.push(...(page.prefixes ?? []).map(inside));
      next = page.nextPageToken;
    } while (next !== undefined);
    return { files: files.sort(), folders: folders.sort() };
  }

  async update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    for (let time = 0; time < UPDATES; time++) {
      const generation = await this.#generation(path);
      const content = await make();
      if (content === undefined) return;
      if (await this.#put(path, content, generation)) return;
      // Not all at the same moment again.
      await wait(Math.random() * (this.#options.pauseMs ?? 500) * (time + 1));
    }
    throw new StoreError(`${path} in ${this.address} keeps changing. Try again.`);
  }

  /** Writes a file. With a `generation`, only if it still is that one: false when it isn't. */
  async #put(path: string, content: Uint8Array, generation?: string): Promise<boolean> {
    checkPath(path);
    const query = new URLSearchParams({
      uploadType: "media",
      name: this.#folder + path,
      fields: "name",
      ...(generation !== undefined && { ifGenerationMatch: generation }),
    });
    const response = await this.#send("POST", `/upload/storage/v1/b/${this.#bucket}/o?${query}`, {
      body: content,
      type: types[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream",
      changed: generation !== undefined,
    });
    return response !== undefined;
  }

  /** Which version of a file is there. `0` stands for none, as the bucket has it. */
  async #generation(path: string): Promise<string> {
    const response = await this.#send("GET", `${this.#file(path)}?fields=generation`, {
      missing: true,
    });
    if (response === undefined) return "0";
    return ((await response.json()) as { generation: string }).generation;
  }

  #file(path: string): string {
    checkPath(path);
    return `/storage/v1/b/${this.#bucket}/o/${encodeURIComponent(this.#folder + path)}`;
  }

  #send(method: "GET" | "POST", path: string): Promise<Response>;
  #send(method: "GET" | "POST", path: string, options: Request): Promise<Response | undefined>;
  async #send(
    method: "GET" | "POST",
    path: string,
    { missing = false, changed = false, body, type }: Request = {},
  ): Promise<Response | undefined> {
    const { token, server = GOOGLE, pauseMs = 500 } = this.#options;
    let problem = "";
    for (let time = 0; time < TRIES; time++) {
      if (time > 0) await wait(pauseMs * 2 ** (time - 1) * (1 + Math.random()));
      const authorization = `Bearer ${await token()}`;
      let response: Response;
      try {
        response = await fetch(server + path, {
          method,
          headers: {
            Authorization: authorization,
            ...(type !== undefined && { "Content-Type": type }),
          },
          ...(body !== undefined && { body: body as Uint8Array<ArrayBuffer> }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        problem = `it can't be reached: ${reason(error)}`;
        continue;
      }
      if (response.ok) return response;
      // Nobody reads it, and it keeps the connection busy.
      await response.body?.cancel();
      const { status } = response;
      if (status === 404 && missing) return undefined;
      if (status === 412 && changed) return undefined;
      problem = problems[status] ?? `it answered ${status}.`;
      if (status !== 408 && status !== 429 && status < 500) break;
    }
    throw new StoreError(`${this.address}: ${problem}`);
  }
}

interface Request {
  /** A file that isn't there is an answer, not a problem. */
  readonly missing?: boolean;
  /** So is one that someone else wrote meanwhile. */
  readonly changed?: boolean;
  readonly body?: Uint8Array;
  readonly type?: string;
}

const problems: Record<number, string> = {
  401: "the access token isn't valid anymore. Get a new one.",
  403: "this account may not do that. It needs the role Storage Object User on the bucket.",
  404: "there is no such bucket.",
};

function reason(error: unknown): string {
  const { message, cause } = error as Error;
  return cause instanceof Error ? `${message} (${cause.message})` : message;
}
