import type { FlowStatus } from "./changes.ts";
import type { History } from "./generated/history.ts";
import type { Flow as FlowSummary, Index } from "./generated/index.ts";
import type { Pull } from "./generated/pulls.ts";
import { entryAt } from "./line.ts";

/** What became of one flow in one variant between two versions. */
export interface VariantChange {
  readonly status: Exclude<FlowStatus, "same">;
  /** SHA-256 of the flow document. Missing when it is new. */
  readonly before?: string;
  /** Missing when it was removed. */
  readonly after?: string;
}

/** A flow that isn't the same in two versions. */
export interface FlowDifference {
  readonly flow: FlowSummary;
  readonly status: VariantChange["status"];
  /** The variants it differs in. */
  readonly variants: Readonly<Record<string, VariantChange>>;
}

/**
 * Every flow that differs between two versions of a line, by their positions. Loads the histories of
 * the flows that may differ, and no others.
 */
export async function changesBetween(
  index: Index,
  from: number,
  to: number,
  loadHistory: (id: string) => Promise<History>,
): Promise<FlowDifference[]> {
  const inRange = (version: number): boolean => version > from && version <= to;
  const candidates = index.flows.filter((flow) =>
    Object.values(flow.variants).some((summary) => summary.versions.some(inRange)),
  );
  const found = await Promise.all(
    candidates.map(async (flow): Promise<FlowDifference | undefined> => {
      const variants: Record<string, VariantChange> = {};
      let existed = false;
      let exists = false;
      for (const [variant, summary] of Object.entries(flow.variants)) {
        const history = await loadHistory(summary.history);
        const before = entryAt(history, from)?.document;
        const after = entryAt(history, to)?.document;
        existed ||= before !== undefined;
        exists ||= after !== undefined;
        if (before === after) continue;
        variants[variant] = {
          status: before === undefined ? "new" : after === undefined ? "removed" : "changed",
          ...(before !== undefined && { before }),
          ...(after !== undefined && { after }),
        };
      }
      if (Object.keys(variants).length === 0) return undefined;
      // A flow that gains or loses one of its variants is still the same flow.
      return { flow, status: !existed ? "new" : !exists ? "removed" : "changed", variants };
    }),
  );
  return found.filter((difference) => difference !== undefined);
}

export function countChanges(differences: readonly FlowDifference[]): Pull["changes"] {
  const count = (status: VariantChange["status"]): number =>
    differences.filter((difference) => difference.status === status).length;
  return { changed: count("changed"), new: count("new"), removed: count("removed") };
}
