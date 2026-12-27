// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * The projects that share a site. The server of the site computes it from their indexes; it isn't in a store.
 */
export interface Projects {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * By title.
   */
  projects: Listed[];
  /**
   * Whether who asks may change settings. Missing when they may not.
   */
  owner?: true;
  /**
   * The address of who asks. They can sign out at `/_auth/logout` of the site. Missing when nobody has to sign in.
   */
  account?: string;
}
export interface Listed {
  /**
   * Its folder in the bucket, and its address on the site.
   */
  id: string;
  /**
   * What people call it. The id when nothing is on its main line yet.
   */
  title: string;
  /**
   * How many flows its main line has.
   */
  flows: number;
  /**
   * How many open pull requests someone can look at.
   */
  pulls: number;
  /**
   * When its main line last changed, ISO 8601. Missing when nothing is on it yet.
   */
  updated?: string;
  /**
   * Pictures of a few of its flows: a SHA-256 and an extension.
   */
  cover: string[];
}
