// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * The pull requests someone can look at. It is computed from their refs, and replaced whenever one of them changes.
 */
export interface Pulls {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * The last one that changed first.
   */
  pulls: Pull[];
}
export interface Pull {
  /**
   * Its flows are in the index pull-<number>.
   */
  number: number;
  title: string;
  /**
   * open: may still change. merged: its flows are on the main line. closed: it was given up.
   */
  state: "open" | "merged" | "closed";
  /**
   * Who made it.
   */
  author?: string;
  /**
   * Where it is reviewed, http or https.
   */
  url?: string;
  /**
   * ISO 8601.
   */
  updated: string;
  /**
   * How many flows it changes, against the build it is compared with.
   */
  changes: {
    changed: number;
    new: number;
    removed: number;
    /**
     * How many of them it didn't say it would change. Missing when it doesn't say what it changes.
     */
    unexpected?: number;
  };
}
