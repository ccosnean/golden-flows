import {
  compareFlows,
  type Entry,
  entryAt,
  type Flow,
  type FlowChange,
  type FlowSummary,
  type Index,
} from "@golden-flows/core";
import { notFound } from "@tanstack/react-router";
import { loadFlow, loadHistory } from "../data.ts";

/** The ways to see what differs between two pictures. */
export const compareViews = ["side", "slider", "highlight"] as const;
export type CompareView = (typeof compareViews)[number];

/** What the address of a flow can say. */
export interface FlowQuery {
  readonly version?: string;
  readonly variant?: string;
  /** The screen to walk through from. */
  readonly step?: string;
  /** Shows what changed, in one of the ways to see it. */
  readonly compare?: CompareView;
  /** The version to compare with. The one before when left out. */
  readonly with?: string;
  /** Also the screens that didn't change. */
  readonly same?: "yes";
}

export interface FlowPageData {
  readonly summary: FlowSummary;
  readonly variant: string;
  readonly flow: Flow;
  /** The positions of the versions where the flow looked different, newest first. */
  readonly versions: readonly number[];
  /** Which of them is shown. */
  readonly version: number;
  /** Where it was removed, when it is gone. */
  readonly removedIn?: number;
  /** The version it is compared with, when there is one. */
  readonly before?: number;
  /** The flow as it was then. */
  readonly old?: Flow;
  /** What changed since then. */
  readonly change?: FlowChange;
  /** Nobody had this flow before: it is new in the version shown. */
  readonly isNew: boolean;
}

/** How an address names a version. It stays the same when newer versions arrive. */
export function versionName(index: Index, version: number): string {
  const found = index.versions[version];
  return found?.draft ? "draft" : (found?.commit.slice(0, 10) ?? "");
}

/** The position of the version an address names, or -1. */
export const versionAt = (index: Index, name: string): number =>
  index.versions.findLastIndex((_, position) => versionName(index, position) === name);

export async function loadFlowPage(
  index: Index,
  id: string,
  wanted: Pick<FlowQuery, "version" | "variant" | "with">,
): Promise<FlowPageData> {
  const summary = index.flows.find((flow) => flow.id === id);
  if (summary === undefined) throw notFound();
  const variants = Object.keys(summary.variants);
  const variant =
    [wanted.variant, index.defaultVariant, ...variants].find(
      (one) => one !== undefined && variants.includes(one),
    ) ?? "";
  const found = summary.variants[variant];
  if (found === undefined) throw notFound();

  const history = await loadHistory(found.history);
  const present = history.entries.filter(
    (entry): entry is Entry & { document: string } => entry.document !== undefined,
  );
  const at = Math.max(
    0,
    wanted.version === undefined ? present.length - 1 : positionOf(index, present, wanted.version),
  );
  const shown = present[at];
  if (shown === undefined) throw notFound();
  const base = wanted.with === undefined ? undefined : versionAt(index, wanted.with);
  if (base === -1) throw notFound();
  // One that isn't older says nothing: then it is the version before, as without it.
  const older = base !== undefined && base < shown.version;
  const before = older
    ? present.find((entry) => entry === entryAt(history, base))
    : present[at - 1];
  const [flow, previous] = await Promise.all([
    loadFlow(shown.document),
    before && loadFlow(before.document),
  ]);
  const last = history.entries.at(-1);
  const family = (version: number) => index.versions[version]?.renderer.family;
  return {
    summary,
    variant,
    flow,
    versions: present.map((entry) => entry.version).reverse(),
    version: shown.version,
    ...(last?.removed && { removedIn: last.version }),
    isNew: before === undefined && shown.version > 0,
    ...(before &&
      previous && {
        before: before.version,
        old: previous,
        change: compareFlows(previous, flow, {
          pictures: family(before.version) === family(shown.version),
        }),
      }),
  };
}

/**
 * The entry shown at a version. A link can name any version of the project, also one that changed
 * nothing in this flow: then it is the entry from before it.
 */
function positionOf(index: Index, present: readonly Entry[], name: string): number {
  const version = versionAt(index, name);
  if (version < 0) throw notFound();
  return present.findLastIndex((entry) => entry.version <= version);
}
