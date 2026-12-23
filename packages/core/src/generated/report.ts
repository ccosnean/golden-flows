// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * What a pull request changes, held against what it said it would. It reports, and decides nothing.
 */
export interface Report {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * The number of the pull request. Missing for work that was checked on a computer.
   */
  pull?: number;
  /**
   * The commit that was recorded.
   */
  commit: string;
  /**
   * The worst there is. unexpected: a flow changed that it didn't name. reduced: less is checked than before. undeclared: flows changed, and it doesn't say which may. expected: only what it named changed. unchanged: no flow changed. Unstable flows don't count.
   */
  verdict: "unexpected" | "reduced" | "undeclared" | "expected" | "unchanged";
  /**
   * Missing when the pull request doesn't say what it changes.
   */
  scope?: {
    /**
     * The flows that may change. Empty when none may.
     */
    patterns: Pattern[];
    /**
     * The patterns it added after it first said what it changes.
     */
    widened: string[];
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
   * Every flow that differs, worst first.
   */
  flows: Flow[];
  /**
   * What is checked less than before.
   */
  reduced: Reduction[];
  /**
   * The patterns that no difference fits: it said they would change, and no screen shows it.
   */
  unchanged: string[];
  /**
   * Files that draw screens and were changed, when no flow shows a difference.
   */
  blind: string[];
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
export interface Flow {
  id: string;
  title: string;
  status: "changed" | "new" | "removed";
  /**
   * unexpected: the pull request says what it changes, and not this. undeclared: it doesn't say what it changes. new: it wasn't there before, so nothing was broken. unstable: it also differs when nothing changed, so this says nothing.
   */
  judgement: "unexpected" | "undeclared" | "expected" | "new" | "unstable";
  /**
   * What the pull request says about it.
   */
  reason?: string;
  /**
   * The variants it differs in.
   *
   * @minItems 1
   */
  variants: string[];
  /**
   * How many screens differ, in the variant with the most.
   */
  steps: {
    /**
     * The picture changed.
     */
    screen: number;
    /**
     * Only the action changed.
     */
    action: number;
    /**
     * New screens.
     */
    added: number;
    /**
     * Screens that are gone.
     */
    removed: number;
  };
  /**
   * A flow of the same judgement that shows every change of this one, so looking at that one is enough: a screen that is part of many journeys changes in all of them.
   */
  sameAs?: string;
}
export interface Reduction {
  /**
   * flow_removed, variant_removed, step_removed: it isn't recorded anymore. not_run: it is missing from a recording that isn't complete. Without a flow: some flow failed that was never recorded before. mask_added: a part of a screen is covered now. problem_removed: a known issue was taken back, and the screen looks the same. renderer_changed: another renderer drew the pictures, so they could not be compared. file_edited: a file that decides what is recorded.
   */
  what:
    | "flow_removed"
    | "variant_removed"
    | "step_removed"
    | "not_run"
    | "mask_added"
    | "problem_removed"
    | "renderer_changed"
    | "file_edited";
  flow?: string;
  /**
   * The title of the flow.
   */
  title?: string;
  /**
   * The name of the step.
   */
  step?: string;
  /**
   * @minItems 1
   */
  variants?: string[];
  file?: string;
  /**
   * Why something is covered, or what was taken back.
   */
  detail?: string;
}
