// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * What the viewer loads first: one line of a project, its versions and a summary of every flow. It is computed from builds, can always be made again, and is the only file that is replaced when something is published.
 */
export interface Index {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  project: {
    id: string;
    /**
     * The name people see.
     */
    title: string;
    /**
     * Where the project lives, http or https.
     */
    url?: string;
  };
  /**
   * main, or pull-<number>.
   */
  line: string;
  /**
   * ISO 8601.
   */
  updated: string;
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
   * The builds of this line, oldest first.
   *
   * @minItems 1
   */
  versions: Version[];
  /**
   * SHA-256 of the search document.
   */
  search: string;
  /**
   * Every flow the line has or had, ordered by address.
   */
  flows: Flow[];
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
/**
 * One build, as the viewer names it.
 */
export interface Version {
  build: string;
  commit: string;
  /**
   * The short name people use for it: a release, a pull request, a commit.
   */
  label: string;
  /**
   * ISO 8601.
   */
  date: string;
  /**
   * One line on what it changed.
   */
  summary?: string;
  /**
   * Who made it.
   */
  author?: string;
  /**
   * http or https.
   */
  url?: string;
  /**
   * The releases that shipped these flows.
   *
   * Items: A tag.
   */
  releases?: string[];
  /**
   * True when one of the releases is what customers use.
   */
  live?: boolean;
  draft?: boolean;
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
}
/**
 * What a list needs to show a flow without opening it.
 */
export interface Flow {
  /**
   * <feature>/<name>.
   */
  id: string;
  /**
   * The newest title.
   */
  title: string;
  /**
   * happy: the journey reaches its goal under the flags and conditions the flow declares (a flag off, an empty list and a user who backs out are happy paths). unhappy: something fails or is refused on the way.
   */
  kind: "happy" | "unhappy";
  /**
   * The feature flag values the flow is recorded with. Only flags the flow varies on, so the flows to delete with a flag are easy to find.
   */
  flags?: {
    [k: string]: boolean | string;
  };
  /**
   * What the screens are based on, as data: the account, the data behind the screens, what the device answers. For example account: under review.
   */
  conditions?: {
    /**
     * The value, as a person would say it.
     */
    [k: string]: string;
  };
  /**
   * Words to filter by, lowercase-kebab.
   */
  tags?: string[];
  /**
   * True when the newest build no longer has the flow.
   */
  removed?: boolean;
  variants: {
    [k: string]: Summary;
  };
}
export interface Summary {
  /**
   * SHA-256 of the newest flow document.
   */
  document: string;
  /**
   * SHA-256 of the flow's history in this variant.
   */
  history: string;
  /**
   * Positions in versions where the flow changed or was removed, oldest first.
   *
   * @minItems 1
   */
  versions: number[];
  /**
   * How many screens.
   */
  steps: number;
  /**
   * How many screens have a known issue.
   */
  problems: number;
  /**
   * The first screens.
   *
   * @minItems 1
   * @maxItems 6
   *
   * Items: The picture's file in the store.
   */
  cover: string[];
}
