import { changesBetween, type FlowDifference, type Index } from "@golden-flows/core";
import { notFound } from "@tanstack/react-router";
import { loadHistory } from "../data.ts";
import { versionAt, versionName } from "./flow_data.ts";

export interface ChangesQuery extends Record<string, string | string[] | undefined> {
  readonly from?: string;
  readonly to?: string;
  /** Only the flows this happened to, or the ones nobody said would change. */
  readonly show?: FlowDifference["status"] | "unexpected";
}

export interface ChangesData {
  /** Positions of the versions it is about. */
  readonly from: number;
  readonly to: number;
  readonly differences: readonly FlowDifference[];
}

export async function loadChanges(
  index: Index,
  wanted: { readonly from?: string; readonly to?: string },
): Promise<ChangesData> {
  const at = (name: string | undefined): number | undefined => {
    if (name === undefined) return undefined;
    const position = versionAt(index, name);
    if (position < 0) throw notFound();
    return position;
  };
  const to = at(wanted.to) ?? index.versions.length - 1;
  const from = at(wanted.from) ?? Math.max(0, to - 1);
  const [older, newer] = from <= to ? [from, to] : [to, from];
  return {
    from: older,
    to: newer,
    differences: await changesBetween(index, older, newer, loadHistory),
  };
}

/** The part of an address that names a range. What it leaves out follows newer versions. */
export function rangeQuery(index: Index, from: number, to: number): { from?: string; to?: string } {
  return {
    ...(from !== to - 1 && { from: versionName(index, from) }),
    ...(to !== index.versions.length - 1 && { to: versionName(index, to) }),
  };
}
