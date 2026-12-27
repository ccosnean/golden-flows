import { createHash } from "node:crypto";
import type { Document, Documents, Fields } from "../src/documents.ts";

export const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** A database that is gone when the test is over. */
export class MemoryDocuments implements Documents {
  readonly all = new Map<string, Document>();
  #version = 0;

  constructor(start: Readonly<Record<string, Fields>> = {}) {
    for (const [path, fields] of Object.entries(start)) this.#set(path, fields);
  }

  async list(collection: string): Promise<Document[]> {
    return [...this.all]
      .filter(([path]) => path.startsWith(`${collection}/`))
      .map(([, one]) => one);
  }

  async get(collection: string, id: string): Promise<Document | undefined> {
    return this.all.get(`${collection}/${id}`);
  }

  async create(collection: string, id: string, fields: Fields): Promise<boolean> {
    if (this.all.has(`${collection}/${id}`)) return false;
    this.#set(`${collection}/${id}`, fields);
    return true;
  }

  async patch(collection: string, id: string, fields: Fields, version?: string): Promise<boolean> {
    const known = this.all.get(`${collection}/${id}`);
    if (known === undefined || (version !== undefined && known.version !== version)) return false;
    this.#set(`${collection}/${id}`, { ...known.fields, ...fields });
    return true;
  }

  async remove(collection: string, id: string, version?: string): Promise<boolean> {
    const known = this.all.get(`${collection}/${id}`);
    if (version !== undefined && known?.version !== version) return false;
    this.all.delete(`${collection}/${id}`);
    return true;
  }

  #set(path: string, fields: Fields): void {
    const id = path.slice(path.indexOf("/") + 1);
    this.all.set(path, { id, fields, version: `${++this.#version}` });
  }
}

/** A bucket that is gone when the test is over. */
export class MemoryFiles {
  readonly all = new Map<string, { readonly content: Uint8Array; readonly version: string }>();
  #version = 0;

  constructor(start: Readonly<Record<string, string>> = {}) {
    for (const [path, text] of Object.entries(start)) this.#set(path, bytes(text));
  }

  async folders(): Promise<string[]> {
    return [...new Set([...this.all.keys()].map((path) => path.split("/")[0] ?? ""))];
  }

  async list(prefix: string): Promise<string[]> {
    return [...this.all.keys()].filter((path) => path.startsWith(prefix)).sort();
  }

  async read(path: string): Promise<Uint8Array | undefined> {
    return this.all.get(path)?.content;
  }

  async version(path: string): Promise<string> {
    return this.all.get(path)?.version ?? "0";
  }

  async replace(path: string, content: Uint8Array, version?: string): Promise<boolean> {
    if (version !== undefined && version !== (await this.version(path))) return false;
    this.#set(path, content);
    return true;
  }

  async remove(path: string): Promise<void> {
    this.all.delete(path);
  }

  #set(path: string, content: Uint8Array): void {
    this.all.set(path, { content, version: `${++this.#version}` });
  }
}

/** Signs someone in, once, and gives what their browser keeps. */
export async function sessionOf(
  documents: Documents,
  uid: string,
  used = new Date(),
): Promise<string> {
  const id = createHash("sha256").update(uid).digest("hex").slice(0, 12);
  const secret = "s".repeat(43);
  const hash = createHash("sha256").update(secret).digest("hex");
  await documents.create("sessions", id, { uid, hash, used: used.toISOString() });
  return `gfs_${id}_${secret}`;
}
