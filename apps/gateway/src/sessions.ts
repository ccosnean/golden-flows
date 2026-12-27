// Who is signed in, in which browser. A session lasts until they sign out, or their account is disabled.
// Firebase's own session cookies end after two weeks at most, whatever someone does.
import type { Documents } from "./documents.ts";
import { type Remembered, remember } from "./remember.ts";
import { isSecret, makeSecret, readSecret } from "./secret.ts";

export const SESSIONS = "sessions";
const KIND = "gfs";
const DAY = 24 * 60 * 60_000;
/** Browsers keep no cookie longer than 400 days. Each visit starts them again. */
export const UNUSED_DAYS = 400;

/** Who someone is now, or undefined when their account is disabled or gone. */
type Find<T> = (uid: string) => Promise<T | undefined>;

export interface Sessions<T> {
  /** Starts one. The answer is what the browser keeps. */
  start(uid: string): Promise<string>;
  /** Whose it is, if it is good. */
  read(text: string): Promise<T | undefined>;
  end(text: string): Promise<void>;
}

export function createSessions<T>(
  documents: Documents,
  keepMs: number,
  find: Find<T>,
): Sessions<T> {
  /** By the whole text, so that nobody gets in with the name of one. */
  const known = new Map<string, Remembered<T | undefined>>();

  async function load(text: string): Promise<T | undefined> {
    const parts = readSecret(KIND, text);
    const found = parts && (await documents.get(SESSIONS, parts.id));
    if (found === undefined || !isSecret(parts?.secret ?? "", found.fields["hash"])) {
      return undefined;
    }
    const { uid, used } = found.fields;
    const unused = Date.now() - Date.parse(`${used}`);
    if (typeof uid !== "string" || !(unused < UNUSED_DAYS * DAY)) return undefined;
    const who = await find(uid);
    if (who !== undefined && unused > DAY) {
      await documents.patch(SESSIONS, found.id, { used: new Date().toISOString() });
    }
    return who;
  }

  return {
    async start(uid) {
      const { id, text, hash } = makeSecret(KIND);
      const now = new Date().toISOString();
      if (!(await documents.create(SESSIONS, id, { uid, hash, created: now, used: now }))) {
        throw new Error(`There is a session ${id} already.`);
      }
      return text;
    },
    async read(text) {
      const one = known.get(text) ?? remember(keepMs, () => load(text));
      known.set(text, one);
      let who: T | undefined;
      try {
        who = await one();
      } finally {
        // Only good ones are kept, or guesses would fill the memory.
        if (who === undefined) known.delete(text);
      }
      return who;
    },
    async end(text) {
      const parts = readSecret(KIND, text);
      const found = parts && (await documents.get(SESSIONS, parts.id));
      if (found && isSecret(parts?.secret ?? "", found.fields["hash"])) {
        await documents.remove(SESSIONS, found.id);
      }
      known.delete(text);
    },
  };
}
