// Generated from spec/schema by `pnpm generate`. Do not edit.

/**
 * One user journey: its screens in order and what the user does between them. An SDK writes it as flow.json next to its pictures; a store keeps the same document with its pictures named by their content.
 */
export interface Flow {
  /**
   * Version of the format. A reader refuses a version it does not know.
   */
  schema: 2;
  /**
   * The part of the product the flow belongs to. Flows are grouped by it.
   */
  feature: string;
  /**
   * Unique within the feature. With the feature it is the flow's address: <feature>/<name>.
   */
  name: string;
  /**
   * The variant this is a recording of: a name in the bundle's variants. Left out for the default variant.
   */
  variant?: string;
  /**
   * Addresses this flow had before, so it keeps their history.
   */
  renamedFrom?: string[];
  /**
   * What the journey is, as a person would say it.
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
   * Who to ask about this flow.
   *
   * Items: A team or a person.
   */
  owners?: string[];
  /**
   * Where to read more: a ticket, a design.
   */
  links?: Link[];
  /**
   * The test that records the flow, relative to its project.
   */
  source?: string;
  /**
   * Anything else a project wants to keep with the flow. Stored and searchable, never interpreted.
   */
  meta?: {
    [k: string]: string;
  };
  /**
   * How a person reaches the first screen, including the account it needs.
   */
  entry?: string;
  /**
   * How the journey ends for the user, in one sentence, when the last screen does not say it.
   */
  outcome?: string;
  /**
   * The screens, in order.
   *
   * @minItems 1
   */
  steps: Step[];
}
export interface Link {
  /**
   * What the link is.
   */
  title: string;
  /**
   * http or https.
   */
  url: string;
}
/**
 * One screen of the journey.
 */
export interface Step {
  /**
   * What the user sees, lowercase snake_case. Steps of two versions are matched by it.
   */
  name: string;
  /**
   * The picture's file name, in the same folder as this file. In a store it is the picture's SHA-256 and its extension.
   */
  image: string;
  picture?: Picture;
  action?: Action;
  /**
   * What to notice on this screen that the picture does not say: what changed, or that nothing did.
   */
  note?: string;
  problem?: Problem;
  /**
   * Parts of the screen that were covered before the picture was written.
   *
   * @minItems 1
   */
  masks?: Mask[];
}
/**
 * What the CLI measures from the picture when it stores the flow. SDKs leave it out.
 */
export interface Picture {
  /**
   * In pixels.
   */
  width: number;
  /**
   * In pixels.
   */
  height: number;
  /**
   * SHA-256 of the decoded picture. Two pictures with the same value look the same, however their files were written.
   */
  pixels: string;
}
/**
 * The one thing the user does on this screen to reach the next one. Never on the last screen, and missing where nobody does anything. One with no place on the screen (a scroll, a wait) has no hotspot.
 */
export interface Action {
  /**
   * The action as a person reads it: Tap “Pay now”.
   */
  text: string;
  /**
   * What kind of action it is.
   */
  type?: "tap" | "type" | "scroll" | "swipe" | "wait" | "other";
  /**
   * What it is done to, as the user sees it.
   */
  target?: string;
  /**
   * What is typed.
   */
  value?: string;
  hotspot?: Area;
}
/**
 * A rectangle on the picture, in fractions of it from the top left corner, rounded to 4 places. It holds at any size the picture is shown.
 */
export interface Area {
  /**
   * Left edge.
   */
  x: number;
  /**
   * Top edge.
   */
  y: number;
  /**
   * Width.
   */
  width: number;
  /**
   * Height.
   */
  height: number;
}
/**
 * A known issue in the product on this screen.
 */
export interface Problem {
  /**
   * What is wrong, as a person would describe it.
   */
  text: string;
  /**
   * open: it should be fixed. accepted: it is known and stays.
   */
  status?: "open" | "accepted";
  /**
   * The ticket.
   */
  url?: string;
}
export interface Mask {
  area: Area;
  /**
   * Why this part can't be shown or can't be made stable.
   */
  reason: string;
}
