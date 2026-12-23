// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * The flows that differ from one recording to the next with the same code. Reports list them apart.
 */
export interface Unstable {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * The commit that was recorded.
   */
  commit: string;
  /**
   * ISO 8601.
   */
  updated: string;
  /**
   * How often it was recorded.
   */
  times: number;
  /**
   * <feature>/<name> of each.
   */
  flows: string[];
}
