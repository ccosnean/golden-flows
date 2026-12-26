// Keys let a program publish to one project. The site keeps only a fingerprint of each, so nobody can
// read one again, and those that were retracted, so it can say what happened to them.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Document, Documents } from "./documents.ts";
import { type Key, kinds } from "./wire.ts";

export const KEYS = "keys";

/** Why a key isn't good, in words for whoever uses it. */
export interface Refusal {
  readonly status: 401 | 403;
  readonly error: string;
}

const HOUR = 60 * 60_000;
const written = /^gfk_([0-9a-f]{12})_([A-Za-z0-9_-]{43})$/;
const NEW_ONE = "An owner of the site can make a new one in the settings of the project.";

const fingerprint = (secret: string): string => createHash("sha256").update(secret).digest("hex");

/** Makes a key. `text` is the only time that it is known. */
export async function makeKey(
  documents: Documents,
  about: Pick<Key, "project" | "kind" | "name" | "by">,
): Promise<{ readonly text: string; readonly key: Key }> {
  const id = randomBytes(6).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const fields = { ...about, created: new Date().toISOString() };
  const made = await documents.create(KEYS, id, { ...fields, hash: fingerprint(secret) });
  if (!made) throw new Error(`There is a key ${id} already.`);
  return { text: `gfk_${id}_${secret}`, key: { id, ...fields } };
}

/** The keys of a project, the newest first. */
export async function keysOf(documents: Documents, project: string): Promise<Key[]> {
  const all = await documents.list(KEYS);
  return all
    .flatMap((one) => keyOf(one) ?? [])
    .filter((key) => key.project === project)
    .sort((a, b) => b.created.localeCompare(a.created));
}

/** Ends a key for good. False when the project has no such key. */
export async function retractKey(
  documents: Documents,
  project: string,
  id: string,
): Promise<boolean> {
  const found = await documents.get(KEYS, id);
  if (found?.fields["project"] !== project) return false;
  if ("retracted" in found.fields) return true;
  return documents.patch(KEYS, id, { retracted: new Date().toISOString() });
}

/** The key that a request brings, or why it isn't good. Asked every time: a retracted one is out at once. */
export async function checkKey(
  documents: Documents,
  authorization: string | null,
  project: string,
): Promise<Key | Refusal> {
  if (authorization === null || authorization === "") {
    return {
      status: 401,
      error: `This needs a key: "Authorization: Bearer <key>", or GOLDEN_FLOWS_API_KEY for the command. ${NEW_ONE}`,
    };
  }
  const [, id, secret] = written.exec(authorization.replace(/^Bearer +/i, "")) ?? [];
  const found = id === undefined ? undefined : await documents.get(KEYS, id);
  const key = found && keyOf(found);
  const expected = Buffer.from(`${found?.fields["hash"]}`);
  const given = Buffer.from(fingerprint(secret ?? ""));
  if (key === undefined || expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { status: 401, error: `This key isn't valid. Was it copied as a whole? ${NEW_ONE}` };
  }
  // Only whoever has the whole key gets to know this.
  if (key.retracted !== undefined) {
    return {
      status: 401,
      error: `The key "${key.name}" was retracted on ${key.retracted.slice(0, 10)}. ${NEW_ONE}`,
    };
  }
  if (key.project !== project) {
    return {
      status: 403,
      error: `The key "${key.name}" is for ${key.project}, not for ${project}.`,
    };
  }
  if (key.used === undefined || Date.now() - Date.parse(key.used) > HOUR) {
    await documents.patch(KEYS, key.id, { used: new Date().toISOString() });
  }
  return key;
}

function keyOf({ id, fields }: Document): Key | undefined {
  const { project, kind, name, created, by, used, retracted } = fields;
  const known = kinds.find((one) => one === kind);
  if (known === undefined || typeof project !== "string") return undefined;
  return {
    id,
    project,
    kind: known,
    name: `${name}`,
    created: `${created}`,
    by: `${by}`,
    ...(typeof used === "string" && { used }),
    // Whatever is in there: it isn't good anymore.
    ...(retracted !== undefined && { retracted: `${retracted}` }),
  };
}
