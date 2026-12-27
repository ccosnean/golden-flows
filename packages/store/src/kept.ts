import type { Store } from "./store.ts";

/** Documents that are named by their content, or that a build is: they never change. */
const forever = /^(objects\/[0-9a-f]{64}\.json|(builds|previews)\/.+\.json)$/;

/**
 * A store that is far away, and is asked only once for what never changes. The versions of a project share
 * most of their flows, so reading several of them asks for the same ones again and again.
 */
export class KeptStore implements Store {
  readonly base: Store;
  readonly #known = new Map<string, Promise<Uint8Array | undefined>>();

  constructor(base: Store) {
    this.base = base;
  }

  read(path: string): Promise<Uint8Array | undefined> {
    if (!forever.test(path)) return this.base.read(path);
    const known = this.#known.get(path);
    if (known !== undefined) return known;
    const asked = this.base.read(path);
    this.#known.set(path, asked);
    // It can still be written, or work the next time.
    const forget = (): void => {
      if (this.#known.get(path) === asked) this.#known.delete(path);
    };
    asked.then((content) => content === undefined && forget(), forget);
    return asked;
  }

  async write(path: string, content: Uint8Array): Promise<void> {
    await this.base.write(path, content);
    if (forever.test(path)) this.#known.set(path, Promise.resolve(content));
  }

  async has(path: string): Promise<boolean> {
    const known = await this.#known.get(path)?.catch(() => undefined);
    return known !== undefined || this.base.has(path);
  }

  list(prefix: string): Promise<string[]> {
    return this.base.list(prefix);
  }

  update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void> {
    return this.base.update(path, make);
  }
}
