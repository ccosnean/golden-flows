// Something long that only its owner has: a key, or a session. The site keeps only a fingerprint, so nobody
// who reads the database can use one.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export interface Secret {
  /** What the site calls it. No secret. */
  readonly id: string;
  /** What its owner keeps. It is known only now. */
  readonly text: string;
  readonly hash: string;
}

export function makeSecret(kind: string): Secret {
  const id = randomBytes(6).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  return { id, text: `${kind}_${id}_${secret}`, hash: fingerprint(secret) };
}

/** The two parts of a text that was made here, or undefined when it can't be one. */
export function readSecret(
  kind: string,
  text: string,
): { readonly id: string; readonly secret: string } | undefined {
  const [, found, id, secret] = /^([a-z]+)_([0-9a-f]{12})_([A-Za-z0-9_-]{43})$/.exec(text) ?? [];
  return found === kind && id !== undefined && secret !== undefined ? { id, secret } : undefined;
}

/** Whether it is the one with this fingerprint. It takes as long when only the end is wrong. */
export function isSecret(secret: string, hash: unknown): boolean {
  const expected = Buffer.from(`${hash}`);
  const given = Buffer.from(fingerprint(secret));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const fingerprint = (secret: string): string => createHash("sha256").update(secret).digest("hex");
