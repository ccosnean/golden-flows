import type { Document, Documents, Fields, Value } from "./documents.ts";

export interface FirestoreOptions {
  readonly project: string;
  readonly token: () => Promise<string>;
  /** Another server than Google's, for tests: `http://127.0.0.1:5408`. */
  readonly server?: string;
}

interface Stored {
  readonly name: string;
  readonly updateTime: string;
  readonly fields?: Readonly<Record<string, Encoded>>;
}
interface Encoded {
  readonly stringValue?: string;
  readonly booleanValue?: boolean;
  readonly arrayValue?: { readonly values?: readonly Encoded[] };
}

/** What Firestore says when a condition of a change isn't met. */
const refused = new Set(["ALREADY_EXISTS", "FAILED_PRECONDITION", "NOT_FOUND"]);

/**
 * Firestore, asked directly: Firebase's library for it makes the function start seconds later, for a
 * few small questions.
 */
export class Firestore implements Documents {
  readonly #options: FirestoreOptions;
  readonly #root: string;

  constructor(options: FirestoreOptions) {
    this.#options = options;
    const server = options.server ?? "https://firestore.googleapis.com";
    this.#root = `${server}/v1/projects/${options.project}/databases/(default)/documents`;
  }

  async list(collection: string): Promise<Document[]> {
    const found: Document[] = [];
    let next: string | undefined;
    do {
      const query = new URLSearchParams({ pageSize: "300", ...(next && { pageToken: next }) });
      const page = (await this.#ask("GET", `/${collection}?${query}`)) as {
        documents?: Stored[];
        nextPageToken?: string;
      };
      found.push(...(page.documents ?? []).map(decoded));
      next = page.nextPageToken;
    } while (next);
    return found;
  }

  async get(collection: string, id: string): Promise<Document | undefined> {
    const stored = (await this.#ask("GET", at(collection, id))) as Stored | undefined;
    return stored && decoded(stored);
  }

  create(collection: string, id: string, fields: Fields): Promise<boolean> {
    return this.#write(collection, id, fields, { exists: false });
  }

  patch(collection: string, id: string, fields: Fields, version?: string): Promise<boolean> {
    return this.#write(collection, id, fields, condition(version) ?? { exists: true });
  }

  remove(collection: string, id: string, version?: string): Promise<boolean> {
    return this.#commit({ delete: this.#name(collection, id) }, condition(version));
  }

  #write(collection: string, id: string, fields: Fields, wanted: object): Promise<boolean> {
    const values = Object.entries(fields).map(([name, value]) => [name, encoded(value)]);
    return this.#commit(
      {
        update: { name: this.#name(collection, id), fields: Object.fromEntries(values) },
        updateMask: { fieldPaths: Object.keys(fields) },
      },
      wanted,
    );
  }

  /** The condition goes in the body: Google's emulator misreads a time that is in the address. */
  async #commit(change: object, wanted: object | undefined): Promise<boolean> {
    const write = { ...change, ...(wanted && { currentDocument: wanted }) };
    return (await this.#ask("POST", ":commit", { writes: [write] })) !== undefined;
  }

  #name(collection: string, id: string): string {
    return `projects/${this.#options.project}/databases/(default)/documents/${collection}/${id}`;
  }

  /** Undefined when it isn't there, or a condition isn't met. */
  async #ask(method: string, path: string, body?: object): Promise<unknown> {
    const response = await fetch(this.#root + path, {
      method,
      headers: {
        Authorization: `Bearer ${await this.#options.token()}`,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return response.json();
    const { error } = (await response.json().catch(() => ({}))) as { error?: { status?: string } };
    // Without a database it says NOT_FOUND too, also about a whole collection.
    const isOne = path === ":commit" || path.split("/").length === 3;
    if (isOne && refused.has(error?.status ?? "")) {
      return undefined;
    }
    throw new Error(
      `Firestore answered ${response.status}, so nobody gets in. Is there a database called ` +
        "(default), and may the function use it (roles/datastore.user)?",
    );
  }
}

const at = (collection: string, id: string): string => `/${collection}/${encodeURIComponent(id)}`;

const condition = (version: string | undefined): object | undefined =>
  version === undefined ? undefined : { updateTime: version };

const encoded = (value: Value): Encoded =>
  typeof value === "string"
    ? { stringValue: value }
    : typeof value === "boolean"
      ? { booleanValue: value }
      : { arrayValue: { values: value.map((one) => ({ stringValue: one })) } };

function decoded({ name, updateTime, fields = {} }: Stored): Document {
  const values = Object.entries(fields).flatMap(([field, value]): [string, Value][] => {
    const read =
      value.stringValue ??
      value.booleanValue ??
      // Something else in there can't mean more than nothing.
      (value.arrayValue
        ? (value.arrayValue.values ?? []).flatMap((one) => one.stringValue ?? [])
        : []);
    return [[field, read]];
  });
  const id = name.slice(name.lastIndexOf("/") + 1);
  return { id, version: updateTime, fields: Object.fromEntries(values) };
}
