import { type Message, send, typeOf, updateInTurns } from "./send.ts";
import { checkPath, type Store, StoreError } from "./store.ts";

export interface SiteOptions {
  /** The project on the site: `https://flows.example/corner-shop`. */
  readonly address: string;
  /** A key from the settings of the project. */
  readonly key: string;
  /** How long to wait before the second try. It doubles each time. */
  readonly pauseMs?: number;
}

const local = /^(localhost|127\.0\.0\.1)$/;

/** A store behind the API of a shared site. The site decides what the key may do. */
export class SiteStore implements Store {
  readonly address: string;
  readonly #api: string;
  readonly #options: SiteOptions;

  constructor(options: SiteOptions) {
    const url = URL.canParse(options.address) ? new URL(options.address) : undefined;
    const [, project] = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(url?.pathname ?? "") ?? [];
    if (url === undefined || project === undefined) {
      throw new StoreError(
        `"${options.address}" is not a project on a site: https://<site>/<project>`,
      );
    }
    // Anyone on the way could read the key.
    if (url.protocol !== "https:" && !local.test(url.hostname)) {
      throw new StoreError(`"${options.address}" has to start with https://`);
    }
    this.address = `${url.origin}/${project}`;
    this.#api = `${url.origin}/_api/v1/${project}/files`;
    this.#options = options;
  }

  async read(path: string): Promise<Uint8Array | undefined> {
    const response = await this.#send("GET", this.#file(path), { expected: [404] });
    if (response.status !== 404) return new Uint8Array(await response.arrayBuffer());
    await response.body?.cancel();
    return undefined;
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    await this.#put(path, content);
  }

  async has(path: string): Promise<boolean> {
    return (await this.#version(path)) !== "0";
  }

  async list(prefix: string): Promise<string[]> {
    const response = await this.#send("GET", `${this.#api}?${new URLSearchParams({ prefix })}`);
    return ((await response.json()) as { files: string[] }).files;
  }

  update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    return updateInTurns(`${path} in ${this.address}`, this.#options.pauseMs, {
      version: () => this.#version(path),
      make,
      write: (content, version) => this.#put(path, content, version),
    });
  }

  async #put(path: string, content: Uint8Array, version?: string): Promise<boolean> {
    const query = version === undefined ? "" : `?${new URLSearchParams({ version })}`;
    const response = await this.#send("PUT", this.#file(path) + query, {
      body: content,
      type: typeOf(path),
      ...(version !== undefined && { expected: [412] }),
    });
    await response.body?.cancel();
    return response.status !== 412;
  }

  async #version(path: string): Promise<string> {
    const response = await this.#send("GET", `${this.#file(path)}?about`);
    return ((await response.json()) as { version: string }).version;
  }

  #file(path: string): string {
    checkPath(path);
    return `${this.#api}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  #send(
    method: Message["method"],
    url: string,
    more: Omit<Message, "method" | "url"> = {},
  ): Promise<Response> {
    const { key, pauseMs } = this.#options;
    return send(
      { address: this.address, token: async () => key, pauseMs, explain },
      { method, url, ...more },
    );
  }
}

/** The site says itself what is wrong. Something else at that address doesn't. */
async function explain(response: Response): Promise<string | undefined> {
  const answer = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
  if (typeof answer?.error === "string") return answer.error;
  return response.status === 404 ? "there is no Golden Flows site here." : undefined;
}
