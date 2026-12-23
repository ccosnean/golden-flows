import { createHash } from "node:crypto";
import {
  canonicalJson,
  type Flow,
  formatProblem,
  type Problem,
  paths,
  type Read,
  readFlow,
} from "@golden-flows/core";
import { measurePicture } from "./picture.ts";
import { type Store, StoreError } from "./store.ts";

export function sha256(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex");
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const toBytes = (text: string): Uint8Array => encoder.encode(text);

/** Problems as a list a person can read. */
export function listProblems(problems: readonly Problem[]): string {
  return problems.map((problem) => `  ${formatProblem(problem)}`).join("\n");
}

/** Reads and checks a document of the store. */
export async function readDocument<T>(
  store: Store,
  path: string,
  reader: (document: unknown) => Read<T>,
): Promise<T | undefined> {
  const content = await store.read(path);
  if (content === undefined) return undefined;
  let document: unknown;
  try {
    document = JSON.parse(decoder.decode(content));
  } catch {
    throw new StoreError(`${path} in the store is not JSON. The file is damaged.`);
  }
  const result = reader(document);
  if (result.ok) return result.value;
  throw new StoreError(
    `${path} in the store doesn't follow the format:\n${listProblems(result.problems)}`,
  );
}

/** Writes a document under the SHA-256 of its content, and returns that. */
export async function putDocument(store: Store, document: unknown): Promise<string> {
  const content = canonicalJson(document);
  const id = sha256(content);
  await putObject(store, paths.document(id), toBytes(content));
  return id;
}

/** Objects never change, so one that is there already is left alone. */
export async function putObject(store: Store, path: string, content: Uint8Array): Promise<void> {
  if (!(await store.has(path))) await store.write(path, content);
}

/** A picture as a stored flow refers to it. */
export type StoredPicture = Pick<Flow["steps"][number], "image" | "picture">;

/** Stores a picture under its content, and measures what it shows. */
export async function putPicture(
  store: Store,
  name: string,
  content: Uint8Array,
): Promise<StoredPicture> {
  const extension = name.endsWith(".webp") ? "webp" : "png";
  const id = sha256(content);
  const picture = measurePicture(name, content);
  await putObject(store, paths.object(id, extension), content);
  return { image: `${id}.${extension}`, ...(picture !== undefined && { picture }) };
}

/** Stores a flow whose pictures are stored already: `pictures` by the name the flow gives them. */
export async function putFlow(
  store: Store,
  flow: Flow,
  pictures: ReadonlyMap<string, StoredPicture>,
): Promise<string> {
  const steps = flow.steps.map((step) => {
    const stored = pictures.get(step.image);
    if (stored === undefined) {
      throw new StoreError(`${flow.feature}/${flow.name}: the picture ${step.image} is missing.`);
    }
    return { ...step, ...stored };
  });
  return putDocument(store, { ...flow, steps });
}

export async function readStoredFlow(store: Store, id: string): Promise<Flow> {
  const flow = await readDocument(store, paths.document(id), (document) => readFlow(document));
  if (flow === undefined) {
    throw new StoreError(`${paths.document(id)} is missing from the store. The store is damaged.`);
  }
  return flow;
}
