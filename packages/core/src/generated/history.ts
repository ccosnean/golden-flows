// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * One flow in one variant, at each version where it changed. The viewer loads it when the flow is opened.
 */
export interface History {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * <feature>/<name>.
   */
  id: string;
  variant: string;
  /**
   * Oldest first. Between two entries the flow looked like the earlier one.
   *
   * @minItems 1
   */
  entries: Entry[];
}
export interface Entry {
  /**
   * Position in the index's versions.
   */
  version: number;
  /**
   * SHA-256 of the flow document. Missing when the flow is removed.
   */
  document?: string;
  /**
   * The flow is gone from this version on.
   */
  removed?: true;
}
