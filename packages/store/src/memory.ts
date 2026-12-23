import { checkPath, type Store } from "./store.ts";

/**
 * A store in memory, on top of another one: it reads through to `base` and keeps every write to
 * itself. `serve` shows work that isn't committed this way, without storing it.
 */
export class MemoryStore implements Store {
  readonly #files = new Map<string, Uint8Array>();
  readonly #base: Store | undefined;

  constructor(base?: Store) {
    this.#base = base;
  }

  async read(path: string): Promise<Uint8Array | undefined> {
    checkPath(path);
    return this.#files.get(path) ?? this.#base?.read(path);
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    checkPath(path);
    this.#files.set(path, content);
  }

  async has(path: string): Promise<boolean> {
    checkPath(path);
    return this.#files.has(path) || ((await this.#base?.has(path)) ?? false);
  }

  async update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    const content = await make();
    if (content !== undefined) await this.write(path, content);
  }

  async list(prefix: string): Promise<string[]> {
    const own = [...this.#files.keys()].filter((path) => path.startsWith(prefix));
    return [...new Set([...own, ...((await this.#base?.list(prefix)) ?? [])])].sort();
  }
}
