// What the site remembers besides the flows: who may see what, and the keys. Each is a small document.

export type Value = string | boolean | readonly string[];
export type Fields = Readonly<Record<string, Value>>;

export interface Document {
  readonly id: string;
  readonly fields: Fields;
  /** Changes with the document, so a change can be refused when someone else made one meanwhile. */
  readonly version: string;
}

/** A small database. Firestore is one. */
export interface Documents {
  list(collection: string): Promise<Document[]>;
  get(collection: string, id: string): Promise<Document | undefined>;
  /** False when there is one already. */
  create(collection: string, id: string, fields: Fields): Promise<boolean>;
  /** Writes the fields that are named, and leaves the others. False when it isn't there, or changed. */
  patch(collection: string, id: string, fields: Fields, version?: string): Promise<boolean>;
  /** False when it changed. */
  remove(collection: string, id: string, version?: string): Promise<boolean>;
}
