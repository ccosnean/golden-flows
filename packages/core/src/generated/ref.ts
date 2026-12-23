// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * A name that points at a build. Refs are the only files of a store that change.
 */
export interface Ref {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * main: the main line. pull: a pull request. release: a tag.
   */
  type: "main" | "pull" | "release";
  /**
   * The branch, the pull request's number, or the tag.
   */
  name: string;
  /**
   * The commit it is at.
   */
  commit: string;
  /**
   * SHA-256 of the build. Missing for a release until a build at or before its commit exists.
   */
  build?: string;
  /**
   * For a pull request: SHA-256 of the main build it is compared with.
   */
  baseline?: string;
  /**
   * For a release: whether it is what customers use.
   */
  live?: boolean;
  /**
   * What to show next to the name.
   */
  title?: string;
  /**
   * http or https.
   */
  url?: string;
  /**
   * ISO 8601.
   */
  updated: string;
  /**
   * For a pull request. open: may still change. merged: its flows are on the main line. closed: it was given up.
   */
  state?: "open" | "merged" | "closed";
  /**
   * For a pull request: who made it.
   */
  author?: string;
  /**
   * For a pull request: how many flows it changes, so a list of them doesn't have to open each.
   */
  changes?: {
    changed: number;
    new: number;
    removed: number;
    /**
     * How many of them it didn't say it would change. Missing when it doesn't say what it changes.
     */
    unexpected?: number;
  };
  /**
   * For a pull request: what it says it changes. Missing when it doesn't say.
   */
  scope?: {
    /**
     * The flows that may change. Empty when none may.
     */
    now: Pattern[];
    /**
     * What it said the first time.
     */
    first: Pattern[];
    /**
     * It only said so after a recording had shown what changed.
     */
    late?: true;
    /**
     * Lines of the scope that could not be read.
     *
     * @minItems 1
     */
    unread?: string[];
  };
  /**
   * For a pull request: the files it changes that draw screens or decide what is recorded.
   */
  files?: string[];
}
export interface Pattern {
  /**
   * <feature>/<flow>. A * stands for any text.
   */
  pattern: string;
  /**
   * Why these flows change, in the words of whoever changes them.
   */
  reason?: string;
}
