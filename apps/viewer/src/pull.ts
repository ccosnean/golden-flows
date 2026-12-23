import { type FlowDifference, type FlowSummary, type Index, pullLine } from "@golden-flows/core";

/** The number of the pull request a line belongs to. */
export function pullOf(line: string): number | undefined {
  const number = /^pull-([1-9]\d*)$/.exec(line)?.[1];
  return number === undefined ? undefined : Number(number);
}

/** The part of an address that names a line. The main line needs none. */
export const lineParam = (pull: number | undefined): { line: string | undefined } => ({
  line: pull === undefined ? undefined : pullLine(pull),
});

/** The order in which changes are shown. */
export const statuses = ["changed", "new", "removed"] as const;

/** What a pull request did to a flow: its line has the version before it, and its own. */
export function statusIn(
  { line }: Pick<Index, "line">,
  { removed, variants }: Pick<FlowSummary, "removed" | "variants">,
): FlowDifference["status"] | undefined {
  if (line === "main") return undefined;
  if (removed) return "removed";
  const versions = Object.values(variants).map((variant) => variant.versions);
  if (versions.every(([first]) => first === 1)) return "new";
  return versions.some((all) => all.includes(1)) ? "changed" : undefined;
}
