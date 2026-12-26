import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { normalize } from "node:path";
import { contentType, isForever, isReadable, paths, viewerHeaders } from "@golden-flows/core";
import { type Store, StoreError } from "@golden-flows/store";
import { DraftView } from "../draft.ts";
import { Failure } from "../failure.ts";
import type { Project } from "../project.ts";
import type { Viewer } from "../viewer.ts";

export interface ServeOptions {
  readonly viewer: Viewer;
  /** Taken as it is. Without one, the first free port from 4400. */
  readonly port?: number;
}

const FIRST_PORT = 4400;
const PORTS = 20;

/** Shows the project's flows on this computer, with what was just recorded as a draft. */
export async function serve(
  project: Project,
  options: ServeOptions,
): Promise<{ url: string; server: Server }> {
  const view = new DraftView(project);
  const server = createServer((request, response) => {
    answer(request.method, request.url ?? "/", request.headers.host, response, {
      view,
      viewer: options.viewer,
    }).catch((error: unknown) => {
      const known = error instanceof StoreError || error instanceof Failure;
      console.error(known ? error.message : error);
      send(
        response,
        500,
        "answer.json",
        JSON.stringify({ error: known ? error.message : "It failed. See the terminal." }),
      );
    });
  });
  const ports =
    options.port === undefined
      ? Array.from({ length: PORTS }, (_, index) => FIRST_PORT + index)
      : [options.port];
  for (const port of ports) {
    if (await listens(server, port)) {
      return { server, url: `http://localhost:${(server.address() as AddressInfo).port}/` };
    }
  }
  throw new Failure(`Port ${ports.join(", ")} is in use. Choose another one with --port.`);
}

/** Only this computer can reach it. */
function listens(server: Server, port: number): Promise<boolean> {
  return new Promise((done, failed) => {
    const onError = (error: NodeJS.ErrnoException): void => {
      if (error.code === "EADDRINUSE") done(false);
      else failed(error);
    };
    server.once("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", onError);
      done(true);
    });
  });
}

interface Sources {
  readonly view: DraftView;
  readonly viewer: Viewer;
}

async function answer(
  method: string | undefined,
  url: string,
  host: string | undefined,
  response: ServerResponse,
  { view, viewer }: Sources,
): Promise<void> {
  // Another site could point its own name at this computer to read the flows.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "")) {
    return send(response, 403, "answer.json", '{"error":"Open it as localhost."}');
  }
  if (method !== "GET" && method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    return send(response, 405, "answer.json", '{"error":"This only reads."}');
  }
  const path = decodePath(url);
  if (path === undefined) return send(response, 400, "answer.json", '{"error":"Not an address."}');
  if (path.startsWith("data/")) {
    const wanted = path.slice("data/".length);
    // On this computer there is only this one.
    if (wanted === paths.projectList) {
      return send(response, 200, wanted, '{"schema":2,"projects":[]}');
    }
    if (!isReadable(wanted)) return missing(response);
    const store: Store = await view.store(wanted === paths.index("main"));
    const content = await store.read(wanted);
    if (content === undefined) return missing(response);
    return send(response, 200, wanted, content);
  }
  const file = path === "" ? "index.html" : path;
  const content = await viewer(file);
  if (content === undefined) return missing(response);
  send(response, 200, file, content);
}

/** The path without its query, or undefined when it leaves the folder. */
function decodePath(url: string): string | undefined {
  try {
    const path = decodeURIComponent(new URL(url, "http://localhost").pathname).slice(1);
    const clean = normalize(path);
    if (path === "") return "";
    return clean.startsWith("..") || clean.startsWith("/") || path.includes("\0")
      ? undefined
      : clean;
  } catch {
    return undefined;
  }
}

const missing = (response: ServerResponse): void =>
  send(response, 404, "answer.json", '{"error":"Not found."}');

function send(
  response: ServerResponse,
  status: number,
  /** Says what kind of file it is, and whether it ever changes. */
  path: string,
  content: string | Uint8Array,
): void {
  response.writeHead(status, {
    ...viewerHeaders,
    "Content-Type": contentType(path),
    "Cache-Control": isForever(path) ? "private, max-age=31536000, immutable" : "no-cache",
  });
  response.end(content);
}
