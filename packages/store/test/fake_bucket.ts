import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { BucketStore } from "../src/index.ts";

interface Stored {
  readonly content: Buffer;
  readonly type: string | undefined;
  readonly generation: number;
}

/** As much of Google Cloud Storage as a store uses, with small pages so there is more than one. */
export class FakeBucket {
  readonly files = new Map<string, Stored>();
  /** Answers given before anything else, one for each request. */
  readonly next: (number | "break")[] = [];
  readonly tokens = new Set<string | undefined>();
  requests = 0;
  #generation = 0;
  readonly #server = createServer((request, response) => void this.#answer(request, response));

  start(): Promise<void> {
    return new Promise((done) => this.#server.listen(0, "127.0.0.1", done));
  }

  stop(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }

  empty(): void {
    this.files.clear();
    this.tokens.clear();
    this.next.length = 0;
    this.requests = 0;
  }

  store(address: string): BucketStore {
    const { port } = this.#server.address() as AddressInfo;
    const server = `http://127.0.0.1:${port}`;
    return new BucketStore({ address, server, token: async () => "a-token", pauseMs: 1 });
  }

  put(name: string, content: Buffer, type?: string): void {
    this.files.set(name, { content, type, generation: ++this.#generation });
  }

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    this.requests++;
    this.tokens.add(request.headers.authorization);
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const special = this.next.shift();
    if (special === "break") return void request.socket.destroy();
    if (special !== undefined) return void response.writeHead(special).end();
    const { pathname, searchParams } = new URL(request.url ?? "", "http://localhost");
    const json = (body: unknown): void => void response.end(JSON.stringify(body));
    if (request.method === "POST" && pathname === "/upload/storage/v1/b/flows/o") {
      const name = searchParams.get("name") ?? "";
      const wanted = searchParams.get("ifGenerationMatch");
      if (wanted !== null && Number(wanted) !== (this.files.get(name)?.generation ?? 0)) {
        return void response.writeHead(412).end();
      }
      this.put(name, Buffer.concat(chunks), request.headers["content-type"]);
      return json({ name });
    }
    if (pathname === "/storage/v1/b/flows/o") {
      const prefix = searchParams.get("prefix") ?? "";
      const all = [...this.files.keys()].filter((name) => name.startsWith(prefix)).sort();
      if (searchParams.get("delimiter") === "/") {
        const ends = all.map((name) => name.indexOf("/", prefix.length) + 1);
        const cut = all.flatMap((name, at) => (ends[at] ? [name.slice(0, ends[at])] : []));
        return json({ prefixes: [...new Set(cut)] });
      }
      const names = all;
      const from = Number(searchParams.get("pageToken") ?? 0);
      const items = names.slice(from, from + 2).map((name) => ({ name }));
      const more = from + 2 < names.length && { nextPageToken: `${from + 2}` };
      return json({ ...(items.length > 0 && { items }), ...more });
    }
    const file = this.files.get(
      decodeURIComponent(/^\/storage\/v1\/b\/flows\/o\/([^/]+)$/.exec(pathname)?.[1] ?? ""),
    );
    if (file === undefined) return void response.writeHead(404).end();
    if (request.method === "DELETE") {
      this.files.delete(decodeURIComponent(pathname.slice(pathname.lastIndexOf("/") + 1)));
      return void response.writeHead(204).end();
    }
    if (searchParams.get("alt") === "media") return void response.end(file.content);
    json({ generation: `${file.generation}` });
  }
}
