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
    return this.#write(at(collection, id), fields, { "currentDocument.exists": "false" });
  }

  patch(collection: string, id: string, fields: Fields, version?: string): Promise<boolean> {
    return this.#write(at(collection, id), fields, condition(version));
  }

  async remove(collection: string, id: string, version?: string): Promise<boolean> {
    const query = version === undefined ? "" : `?${new URLSearchParams(condition(version))}`;
    return (await this.#ask("DELETE", at(collection, id) + query)) !== undefined;
  }

  async #write(path: string, fields: Fields, wanted: Record<string, string>): Promise<boolean> {
    const query = new URLSearchParams(wanted);
    for (const name of Object.keys(fields)) query.append("updateMask.fieldPaths", name);
    const body = {
      fields: Object.fromEntries(
        Object.entries(fields).map(([name, value]) => [name, encoded(value)]),
      ),
    };
    return (await this.#ask("PATCH", `${path}?${query}`, body)) !== undefined;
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
    if (path.split("?")[0]?.split("/").length === 3 && refused.has(error?.status ?? "")) {
      return undefined;
    }
    throw new Error(
      `Firestore answered ${response.status}, so nobody gets in. Is there a database called ` +
        "(default), and may the function use it (roles/datastore.user)?",
    );
  }
}

const at = (collection: string, id: string): string => `/${collection}/${encodeURIComponent(id)}`;

const condition = (version: string | undefined): Record<string, string> =>
  version === undefined
    ? { "currentDocument.exists": "true" }
    : { "currentDocument.updateTime": version };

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
