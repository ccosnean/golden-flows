// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * The words of every flow as it is now, in its default variant. The viewer loads it when someone searches.
 */
export interface Search {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * By address.
   */
  flows: {
    [k: string]: Words;
  };
}
export interface Words {
  /**
   * How a person reaches the first screen.
   */
  entry?: string;
  /**
   * How the journey ends.
   */
  outcome?: string;
  /**
   * @minItems 1
   */
  steps: Step[];
}
export interface Step {
  /**
   * The step's name.
   */
  name: string;
  /**
   * What the user does there.
   */
  action?: string;
  /**
   * What to notice.
   */
  note?: string;
  /**
   * The known issue.
   */
  problem?: string;
}
