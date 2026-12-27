// What goes between the pages and the site. Both use it, so nothing here needs Node.

/** What people may know of a key. */
export interface Key {
  readonly id: string;
  readonly project: string;
  readonly name: string;
  readonly created: string;
  readonly by: string;
  /** About when it was last used. */
  readonly used?: string;
  readonly retracted?: string;
}

/** What the settings page shows. */
export interface ProjectSettings {
  readonly owners: readonly string[];
  readonly people: readonly { readonly rule: string; readonly everywhere: boolean }[];
  readonly keys: readonly Key[];
}

/** What is gone when a project is deleted. */
export interface ProjectContents {
  readonly files: number;
  readonly versions: number;
  readonly pulls: number;
}

/** How far deleting a project is. It is asked again until nothing is left. */
export interface Deleted {
  readonly left: number;
}

/** The address a project gets from its name, when nobody chooses another. */
export const addressOf = (title: string): string =>
  title
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s_-]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
