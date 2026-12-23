/**
 * Where builds are kept: files by path. A folder now, a bucket later. Paths come from `paths` in
 * core and always use `/`.
 */
export interface Store {
  /** The file, or undefined when there is none. */
  read(path: string): Promise<Uint8Array | undefined>;
  /** Writes the file as a whole: a reader sees the old one or the new one, never a part. */
  write(path: string, content: Uint8Array): Promise<void>;
  has(path: string): Promise<boolean>;
  /** The paths that start with `prefix`, in order. */
  list(prefix: string): Promise<string[]>;
  /**
   * Writes a file that is made from the rest of the store. When someone else writes it meanwhile,
   * `make` runs again, so the last one written knows of everything. Without a result nothing is written.
   */
  update(path: string, make: () => Promise<Uint8Array | undefined>): Promise<void>;
}

/** Something about a store or a recording that a person has to fix. The message says how. */
export class StoreError extends Error {
  override readonly name = "StoreError";
}

const allowed = /^[A-Za-z0-9_%.-]+(\/[A-Za-z0-9_%.-]+)*$/;

/** Refuses a path that could lead outside the store. */
export function checkPath(path: string): void {
  if (!allowed.test(path) || path.split("/").some((part) => part === "." || part === "..")) {
    throw new StoreError(`"${path}" is not a path in a store.`);
  }
}
