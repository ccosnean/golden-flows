import { type Message, send, typeOf, updateInTurns } from "./send.ts";
import { checkPath, type Store, StoreError } from "./store.ts";

const GOOGLE = "https://storage.googleapis.com";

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
    const response = await this.#send("GET", `${this.#file(path)}?alt=media`, { expected: [404] });
    if (response.status !== 404) return new Uint8Array(await response.arrayBuffer());
    await response.body?.cancel();
    return undefined;
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    await this.replace(path, content);
  }

  async has(path: string): Promise<boolean> {
    return (await this.version(path)) !== "0";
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

  update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    return updateInTurns(`${path} in ${this.address}`, this.#options.pauseMs, {
      version: () => this.version(path),
      make,
      write: (content, version) => this.replace(path, content, version),
    });
  }

  /** Writes a file. With a `version`, only if it still is that one: false when it isn't. */
  async replace(path: string, content: Uint8Array, version?: string): Promise<boolean> {
    checkPath(path);
    const query = new URLSearchParams({
      uploadType: "media",
      name: this.#folder + path,
      fields: "name",
      ...(version !== undefined && { ifGenerationMatch: version }),
    });
    const response = await this.#send("POST", `/upload/storage/v1/b/${this.#bucket}/o?${query}`, {
      body: content,
      type: typeOf(path),
      ...(version !== undefined && { expected: [412] }),
    });
    await response.body?.cancel();
    return response.status !== 412;
  }

  /** Deletes a file. One that isn't there is fine. */
  async remove(path: string): Promise<void> {
    const response = await this.#send("DELETE", this.#file(path), { expected: [404] });
    await response.body?.cancel();
  }

  /** Which version of a file is there. `0` stands for none, as the bucket has it. */
  async version(path: string): Promise<string> {
    const response = await this.#send("GET", `${this.#file(path)}?fields=generation`, {
      expected: [404],
    });
    if (response.status === 404) {
      await response.body?.cancel();
      return "0";
    }
    return ((await response.json()) as { generation: string }).generation;
  }

  #file(path: string): string {
    checkPath(path);
    return `/storage/v1/b/${this.#bucket}/o/${encodeURIComponent(this.#folder + path)}`;
  }

  #send(
    method: Message["method"],
    path: string,
    more: Omit<Message, "method" | "url"> = {},
  ): Promise<Response> {
    const { token, server = GOOGLE, pauseMs } = this.#options;
    const explain = async ({ status }: Response) => problems[status];
    return send(
      { address: this.address, token, pauseMs, explain },
      { method, url: server + path, ...more },
    );
  }
}

const problems: Record<number, string> = {
  401: "the access token isn't valid anymore. Get a new one.",
  403: "this account may not do that. It needs the role Storage Object User on the bucket.",
  404: "there is no such bucket.",
};
