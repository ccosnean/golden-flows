// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * What is true for every flow of one recording. An SDK writes it as bundle.json at the top of its output folder.
 */
export interface Bundle {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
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
