// The API that programs publish with: the files of one project, for whoever has a key of it. What comes
// in is checked before anything is kept, because the site shows it to people.
import { createHash } from "node:crypto";
import {
  contentType,
  formatProblem,
  type Read,
  readBuild,
  readIndex,
  readPulls,
  readRef,
  readReport,
  readUnstable,
} from "@golden-flows/core";
import type { Documents } from "./documents.ts";
import { checkKey } from "./keys.ts";
import type { Kind } from "./wire.ts";

/** The files of every project, by their path in the bucket. */
export interface Files {
  read(path: string): Promise<Uint8Array | undefined>;
  list(prefix: string): Promise<string[]>;
  /** `0` when there is none. */
  version(path: string): Promise<string>;
  /** False when it isn't at that version anymore. */
  replace(path: string, content: Uint8Array, version?: string): Promise<boolean>;
}

/** More than any screen or index, and little enough for several at once. */
const LARGEST = 20 * 1024 * 1024;

const id = "[0-9a-f]{64}";
const objects = new RegExp(`^objects/${id}\\.(json|png|webp)$`);
const builds = new RegExp(`^builds/[0-9a-f]{7,64}/${id}\\.json$`);
const previews = new RegExp(`^previews/[0-9a-f]{7,64}/${id}\\.json$`);
const pullIndex = /^index\/pull-[1-9]\d{0,9}\.json$/;
const pullReport = /^index\/pull-[1-9]\d{0,9}-report\.json$/;
const pullRef = /^refs\/pulls\/[1-9]\d{0,9}\.json$/;

interface Shape {
  readonly path: RegExp;
  readonly preview?: true;
  /** Its name is the SHA-256 of what is in it, so it never changes. */
  readonly named?: true;
  readonly read?: (document: unknown) => Read<unknown>;
}

/** Everything there can be in a store. Whatever else someone sends is refused. */
const shapes: readonly Shape[] = [
  { path: objects, preview: true, named: true },
  { path: previews, preview: true, named: true, read: readBuild },
  { path: pullRef, preview: true, read: readRef },
  { path: pullIndex, preview: true, read: readIndex },
  { path: pullReport, preview: true, read: readReport },
  { path: /^index\/pulls\.json$/, preview: true, read: readPulls },
  { path: builds, named: true, read: readBuild },
  { path: /^refs\/main\.json$/, read: readRef },
  { path: /^refs\/releases\/[A-Za-z0-9_%.-]+\.json$/, read: readRef },
  { path: /^refs\/unstable\.json$/, read: readUnstable },
  { path: /^index\/main\.json$/, read: readIndex },
];

/** Answers `_api/v1/<project>/files…`. `path` is what comes after `_api/`. */
export async function answerApi(
  { documents, files }: { readonly documents: Documents; readonly files: Files },
  request: Request,
  path: string,
): Promise<Response> {
  const [, project, inside] = /^v1\/([a-z0-9]+(?:-[a-z0-9]+)*)\/files(?:\/(.+))?$/.exec(path) ?? [];
  if (project === undefined) return say(404, "The API has nothing at this address.");
  const key = await checkKey(documents, request.headers.get("Authorization"), project);
  if ("status" in key) return say(key.status, key.error);
  const { searchParams } = new URL(request.url);

  if (inside === undefined) {
    if (request.method !== "GET") return say(405, "Only GET.");
    const all = await files.list(`${project}/${searchParams.get("prefix") ?? ""}`);
    return Response.json({ files: all.map((file) => file.slice(project.length + 1)) });
  }
  const shape = shapes.find((one) => one.path.test(inside));
  if (shape === undefined) return say(404, `A project has no file "${inside.slice(0, 200)}".`);
  const file = `${project}/${inside}`;
  if (request.method === "GET") {
    if (searchParams.has("about")) return Response.json({ version: await files.version(file) });
    const content = await files.read(file);
    if (content === undefined) return say(404, `${inside} isn't there.`);
    return new Response(content as Uint8Array<ArrayBuffer>, {
      headers: { "Content-Type": contentType(inside) },
    });
  }
  if (request.method !== "PUT") return say(405, "Only GET and PUT.");
  if (!mayWrite(key.kind, shape)) {
    return say(
      403,
      `The key "${key.name}" is for previews, so it can't write ${inside}. The main line needs a ` +
        "key that publishes.",
    );
  }
  const content = new Uint8Array(await request.arrayBuffer());
  if (content.length > LARGEST) return say(413, `${inside} is larger than 20 MB.`);
  const wrong = problemWith(shape, inside, content);
  if (wrong !== undefined) return say(400, `${inside} ${wrong}`);
  // What is there under this name is the same.
  if (shape.named && (await files.version(file)) !== "0")
    return new Response(null, { status: 204 });
  const version = searchParams.get("version") ?? undefined;
  if (version !== undefined && !/^\d{1,20}$/.test(version)) return say(400, "This is no version.");
  if (await files.replace(file, content, version)) return new Response(null, { status: 204 });
  return say(412, `${inside} was changed meanwhile.`);
}

const mayWrite = (kind: Kind, shape: Shape): boolean =>
  kind === "publish" || shape.preview === true;

function problemWith(shape: Shape, path: string, content: Uint8Array): string | undefined {
  if (shape.named) {
    const name = path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf("."));
    const is = createHash("sha256").update(content).digest("hex");
    if (is !== name) return "isn't what its name says. Was it cut off on the way?";
  }
  const start = Buffer.from(content.subarray(0, 12)).toString("latin1");
  if (path.endsWith(".png"))
    return start.startsWith("\x89PNG\r\n\x1a\n") ? undefined : "is no PNG.";
  if (path.endsWith(".webp")) return /^RIFF[\s\S]{4}WEBP$/.test(start) ? undefined : "is no WebP.";
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(content));
  } catch {
    return "is not JSON.";
  }
  const read = shape.read?.(document);
  if (read === undefined || read.ok) return undefined;
  const problems = read.problems.slice(0, 5).map(formatProblem).join("; ");
  return `doesn't follow the format: ${problems}. The command and the site may be of different versions.`;
}

const say = (status: number, error: string): Response => Response.json({ error }, { status });
