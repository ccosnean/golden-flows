// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * Every flow of one project at one commit. It never changes once written, and is named by the SHA-256 of its content.
 */
export interface Build {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * The project's id.
   */
  project: string;
  /**
   * When the build was made, ISO 8601.
   */
  created: string;
  commit: {
    /**
     * The full commit id.
     */
    sha: string;
    /**
     * The branch it was recorded on.
     */
    branch?: string;
    /**
     * When it was committed, ISO 8601.
     */
    date: string;
    /**
     * Who wrote it.
     */
    author?: string;
    /**
     * The first line of the commit message.
     */
    message?: string;
  };
  /**
   * The first-parent commits before this one, newest first, back to one the store already has. They put builds in order, whenever they arrive.
   */
  ancestors: string[];
  /**
   * True for work that is not committed.
   */
  draft?: boolean;
  /**
   * The pull request it was recorded for.
   */
  pull?: {
    number: number;
    /**
     * Its title.
     */
    title?: string;
    /**
     * http or https.
     */
    url?: string;
  };
  /**
   * The CI run, http or https.
   */
  run?: string;
  /**
   * Who made the change, when known.
   */
  madeBy?: {
    type: "person" | "agent";
    /**
     * Who.
     */
    name?: string;
    /**
     * What was asked for: a link, http or https.
     */
    task?: string;
  };
  /**
   * What recorded the flows.
   */
  sdk: {
    /**
     * For example golden_flows (Flutter).
     */
    name: string;
    /**
     * The SDK's version.
     */
    version: string;
  };
  renderer: {
    /**
     * What draws the pictures: <operating system>/<engine>. Only pictures of the same family are compared.
     */
    family: string;
    /**
     * The exact versions behind the family. A change here explains a change in many pictures.
     */
    versions: {
      /**
       * A version.
       */
      [k: string]: string;
    };
  };
  /**
   * What variants can differ in, in the order people see it. Needed when there is more than one variant.
   */
  axes?: Axis[];
  /**
   * The variants flows are recorded in, by name.
   */
  variants: {
    [k: string]: Variant;
  };
  /**
   * The variant a flow without one belongs to. A flow's title, kind, flags and tags are read from it.
   */
  defaultVariant: string;
  /**
   * Which variants were recorded, and whether all of their flows were.
   *
   * @minItems 1
   */
  coverage: {
    variant: string;
    /**
     * True when every flow of the variant was recorded. Only then does a missing flow count as removed.
     */
    complete: boolean;
  }[];
  /**
   * The flows of this build: address, then variant, then the SHA-256 of the flow document.
   */
  flows: {
    [k: string]: {
      [k: string]: string;
    };
  };
}
/**
 * One way in which variants differ: the screen, the theme, the language, or anything else a project names.
 */
export interface Axis {
  id: string;
  /**
   * The name people see. Made from the id when left out.
   */
  title?: string;
  /**
   * In the order people see them.
   *
   * @minItems 1
   */
  options: Option[];
}
/**
 * One choice on an axis. Every option of an axis sets the same settings, or none: then only the project knows what it means.
 */
export interface Option {
  id: string;
  /**
   * The name people see. Made from the id when left out.
   */
  title?: string;
  /**
   * In logical pixels.
   */
  width?: number;
  /**
   * In logical pixels.
   */
  height?: number;
  /**
   * Picture pixels per logical pixel.
   */
  density?: number;
  theme?: "light" | "dark";
  /**
   * A language tag, such as en or ar-AE.
   */
  locale?: string;
  /**
   * For the web: the browser.
   */
  browser?: string;
}
/**
 * One combination of options the flows are recorded in, with the settings it was recorded with. They have to be the ones its options set.
 */
export interface Variant {
  /**
   * In logical pixels.
   */
  width: number;
  /**
   * In logical pixels.
   */
  height: number;
  /**
   * Picture pixels per logical pixel.
   */
  density: number;
  theme?: "light" | "dark";
  /**
   * A language tag, such as en or ar-AE.
   */
  locale?: string;
  /**
   * For the web: the browser.
   */
  browser?: string;
  /**
   * Its option on each axis: axis → option.
   */
  options?: {
    [k: string]: string;
  };
}
