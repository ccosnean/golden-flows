// Shows out/ the way Firebase Hosting does, with the headers in firebase.json.
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, matchesGlob, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

export async function serve(port: number): Promise<{ readonly url: string; server: Server }> {
  const { hosting } = JSON.parse(readFileSync(join(root, "firebase.json"), "utf8")) as {
    hosting: { headers: { source: string; headers: { key: string; value: string }[] }[] };
  };
  const server = createServer(async (request, response) => {
    const asked = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname));
    const path = asked.endsWith("/") ? `${asked}index.html` : asked;
    // Of two that say the same thing, the later one counts.
    for (const { source, headers } of hosting.headers) {
      if (!matchesGlob(path, source.startsWith("/") ? source : `/${source}`)) continue;
      for (const { key, value } of headers) response.setHeader(key, value);
    }
    const content = await readFile(join(root, "out", path)).catch(() => undefined);
    response.writeHead(content === undefined ? 404 : 200, {
      "Content-Type": types[content === undefined ? ".html" : extname(path)] ?? "text/plain",
    });
    response.end(content ?? (await readFile(join(root, "out/404.html"))));
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return { server, url: `http://localhost:${(server.address() as AddressInfo).port}/` };
}

if (import.meta.main) console.log(`The page is at ${(await serve(4500)).url}`);
