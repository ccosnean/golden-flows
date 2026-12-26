// What goes between the settings page and the site. Both use it, so nothing here needs Node.

/** `publish` may write everything of a project. `preview` only what is about pull requests. */
export const kinds = ["publish", "preview"] as const;
export type Kind = (typeof kinds)[number];

/** What people may know of a key. */
export interface Key {
  readonly id: string;
  readonly project: string;
  readonly kind: Kind;
  readonly name: string;
  readonly created: string;
  readonly by: string;
  /** About when it was last used. */
  readonly used?: string;
  readonly retracted?: string;
}

/** What the page shows. */
export interface ProjectSettings {
  readonly owners: readonly string[];
  readonly people: readonly { readonly rule: string; readonly everywhere: boolean }[];
  readonly keys: readonly Key[];
}
