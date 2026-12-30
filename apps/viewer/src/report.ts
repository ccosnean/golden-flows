import type { FlowDifference, JudgedFlow, Report } from "@goldenflows/core";
import { plural } from "./format.ts";
import { statuses } from "./pull.ts";

export interface Section {
  readonly id: string;
  readonly title: string;
  readonly differences: readonly FlowDifference[];
}

const statusTitles = { changed: "Changed", new: "New", removed: "Removed" } as const;

/** In the order someone has to look at them. */
const judgements = ["unexpected", "undeclared", "expected", "new", "unstable"] as const;

export const judgementTitles: Record<JudgedFlow["judgement"], string> = {
  unexpected: "Not expected",
  undeclared: "Not declared",
  expected: "Expected",
  new: "New",
  unstable: "Unstable",
};

/** Changes under headings: by what was said about them, or else by what happened. */
export function sectionsOf(
  differences: readonly FlowDifference[],
  report: Report | undefined,
): Section[] {
  const judged = new Map(report?.flows.map(({ id, judgement }) => [id, judgement]));
  const all: readonly Section[] =
    report === undefined
      ? statuses.map((id) => ({
          id,
          title: statusTitles[id],
          differences: differences.filter(({ status }) => status === id),
        }))
      : judgements.map((id) => ({
          id,
          title: judgementTitles[id],
          differences: differences.filter(({ flow }) => judged.get(flow.id) === id),
        }));
  return all.filter((section) => section.differences.length > 0);
}

/** The flows of a report in the order they are shown, each change once. `also` is always there. */
export const orderOf = ({ flows }: Report, also: string): string[] =>
  flows.filter(({ id, sameAs }) => sameAs === undefined || id === also).map(({ id }) => id);

/**
 * Takes out the flows that show nothing another one doesn't, unless that one isn't shown. Returns how
 * many each flow stands for.
 */
export function withoutRepeats(
  differences: readonly FlowDifference[],
  report: Report | undefined,
  opened: ReadonlySet<string>,
): { readonly shown: readonly FlowDifference[]; readonly standsFor: ReadonlyMap<string, number> } {
  const present = new Set(differences.map(({ flow }) => flow.id));
  const sameAs = new Map(
    report?.flows.flatMap(({ id, sameAs }) =>
      sameAs !== undefined && present.has(sameAs) ? [[id, sameAs] as const] : [],
    ),
  );
  const standsFor = new Map<string, number>();
  const repeats = new Map<string, FlowDifference[]>();
  for (const difference of differences) {
    const other = sameAs.get(difference.flow.id);
    if (other === undefined) continue;
    standsFor.set(other, (standsFor.get(other) ?? 0) + 1);
    repeats.set(other, [...(repeats.get(other) ?? []), difference]);
  }
  const shown = differences
    .filter(({ flow }) => !sameAs.has(flow.id))
    // Right after the one they are like.
    .flatMap((one) => [one, ...(opened.has(one.flow.id) ? (repeats.get(one.flow.id) ?? []) : [])]);
  return { shown, standsFor };
}

/** What is worth opening the details of a report for, each in a few words. */
export function notesOf({ scope, reduced, unchanged, blind }: Report): string[] {
  const edited = reduced.filter(({ what }) => what === "file_edited").length;
  const lost = reduced.length - edited;
  return [
    lost > 0 && `${lost.toLocaleString("en")} no longer checked`,
    edited > 0 && `${plural(edited, "setup file")} edited`,
    unchanged.length > 0 && `${unchanged.length.toLocaleString("en")} expected but unchanged`,
    blind.length > 0 && "screen code edited, nothing looks different",
    scope?.unread !== undefined && "part of the description could not be read",
  ].filter((note) => note !== false);
}

/** Flows that are meant to change for one reason. */
export interface ExpectedGroup {
  readonly reason: string | undefined;
  readonly patterns: readonly string[];
}

/** What the author said would change, by reason: what was said at first, and what was added later. */
export function expectedOf(scope: Report["scope"] | undefined): {
  readonly first: readonly ExpectedGroup[];
  readonly later: readonly ExpectedGroup[];
} {
  const { patterns = [], widened = [] } = scope ?? {};
  const grouped = (some: typeof patterns): ExpectedGroup[] =>
    [...Map.groupBy(some, ({ reason }) => reason)].map(([reason, all]) => ({
      reason,
      patterns: all.map(({ pattern }) => pattern),
    }));
  return {
    first: grouped(patterns.filter(({ pattern }) => !widened.includes(pattern))),
    later: grouped(patterns.filter(({ pattern }) => widened.includes(pattern))),
  };
}
