import type { FlowDifference } from "./between.ts";
import { compareFlows, type StepChange } from "./changes.ts";
import type { Build } from "./generated/build.ts";
import type { Config } from "./generated/config.ts";
import type { Area, Flow, Step } from "./generated/flow.ts";
import type { Report } from "./generated/report.ts";
import { fits } from "./pattern.ts";
import { type Scope, widenedBy } from "./scope.ts";

export type JudgedFlow = Report["flows"][number];
export type Reduction = Report["reduced"][number];

/** These decide what is recorded in every project. */
const ALWAYS_GUARDED = ["goldenflows.json", "golden-flows.json", ".github/workflows/*"];

export type JudgeSettings = Pick<Config, "screens" | "guarded">;

export interface Case {
  /** Missing for work that isn't a pull request yet. */
  readonly pull?: number | undefined;
  /** The main build from where the pull request left. */
  readonly before: Build;
  readonly after: Build;
  /** The flows that differ between the two. */
  readonly differences: readonly FlowDifference[];
  /** A stored flow by its id. */
  readonly document: (id: string) => Flow;
  readonly scope?: Scope | undefined;
  /** The files the pull request changes. */
  readonly files: readonly string[];
  readonly settings: JudgeSettings;
  /** The flows that differ from one recording to the next with the same code. */
  readonly unstable?: readonly string[];
}

/** Whether a changed file matters to the report. */
export const isTold = (file: string, { screens = [], guarded = [] }: JudgeSettings): boolean =>
  fits(file, [...ALWAYS_GUARDED, ...guarded, ...screens]);

/** Holds what a pull request changes against what it said it would. It decides nothing. */
export function judge(input: Case): Report {
  const { pull, after, differences, scope, files, settings } = input;
  const flows = withSameChanges(
    input,
    differences.map((difference) => judgeFlow(input, difference)).sort(worstFirst),
  );
  const unexpected = new Set(
    flows.filter((flow) => flow.judgement === "unexpected").map(({ id }) => id),
  );
  // A flow that failed could show what the others don't. The report says that one is missing instead.
  const complete = after.coverage.every((variant) => variant.complete);
  // Without a flow before, nothing was protected.
  const first = Object.keys(input.before.flows).length === 0;
  const reduced = first
    ? []
    : [
        ...reductions(input).filter(
          // It is among what wasn't expected already.
          ({ what, flow }) => what !== "flow_removed" || !unexpected.has(flow ?? ""),
        ),
        ...files
          .filter((file) => fits(file, [...ALWAYS_GUARDED, ...(settings.guarded ?? [])]))
          .map((file): Reduction => ({ what: "file_edited", file })),
      ];
  return {
    schema: 2,
    ...(pull !== undefined && { pull }),
    commit: after.commit.sha,
    verdict: verdictOf({ flows, reduced }),
    ...(scope && {
      scope: {
        patterns: scope.now,
        widened: widenedBy(scope),
        ...(scope.late && { late: true }),
        ...(scope.unread && { unread: scope.unread }),
      },
    }),
    flows,
    reduced,
    unchanged: (complete ? (scope?.now ?? []) : [])
      .map(({ pattern }) => pattern)
      .filter((pattern) => !flows.some(({ id }) => fits(id, [pattern]))),
    blind:
      !complete || flows.some(({ judgement }) => judgement !== "unstable")
        ? []
        : files.filter((file) => fits(file, settings.screens ?? [])),
  };
}

/**
 * Whether a pull request is worth showing to anybody: a flow is different, or less is checked than before.
 * A flow that differs by itself is no reason, and neither is a file that was edited without any effect.
 */
export const isWorthShowing = ({ flows, reduced }: Pick<Report, "flows" | "reduced">): boolean =>
  flows.some(({ judgement }) => judgement !== "unstable") ||
  reduced.some(({ what }) => what !== "file_edited");

/** The worst that is in a report. */
export function verdictOf({
  flows,
  reduced,
}: Pick<Report, "flows" | "reduced">): Report["verdict"] {
  const has = (judgement: JudgedFlow["judgement"]): boolean =>
    flows.some((flow) => flow.judgement === judgement);
  if (has("unexpected")) return "unexpected";
  if (reduced.length > 0) return "reduced";
  if (has("undeclared")) return "undeclared";
  return has("expected") || has("new") ? "expected" : "unchanged";
}

const order = ["unexpected", "undeclared", "expected", "new", "unstable"];
const worstFirst = (a: JudgedFlow, b: JudgedFlow): number =>
  order.indexOf(a.judgement) - order.indexOf(b.judgement) || (a.id < b.id ? -1 : 1);

function judgeFlow(input: Case, { flow, status, variants }: FlowDifference): JudgedFlow {
  const { scope, document, unstable = [] } = input;
  const patterns = scope?.now.filter(({ pattern }) => fits(flow.id, [pattern]));
  const reason = patterns?.find((pattern) => pattern.reason)?.reason;
  const judgement =
    status === "changed" && unstable.includes(flow.id)
      ? "unstable"
      : status === "new"
        ? "new"
        : patterns === undefined
          ? "undeclared"
          : patterns.length > 0
            ? "expected"
            : "unexpected";
  const read = (id: string | undefined) => (id === undefined ? undefined : document(id));
  const counts = Object.values(variants).map(({ before, after }) => {
    const { steps } = compareFlows(read(before), read(after), { pictures: samePictures(input) });
    const count = (wanted: StepChange["status"]): number =>
      steps.filter((step) => step.status === wanted).length;
    return {
      screen: count("screen"),
      action: count("action"),
      added: count("added"),
      removed: count("removed"),
    };
  });
  const total = ({ screen, action, added, removed }: JudgedFlow["steps"]): number =>
    screen + action + added + removed;
  return {
    id: flow.id,
    title: flow.title,
    status,
    judgement,
    ...(reason && { reason }),
    variants: Object.keys(variants),
    steps: counts.reduce((most, one) => (total(one) > total(most) ? one : most)),
  };
}

/** Points every flow whose changes are all in another one at that one. */
function withSameChanges(input: Case, flows: readonly JudgedFlow[]): JudgedFlow[] {
  const differences = new Map(input.differences.map((one) => [one.flow.id, one]));
  const changes = new Map(
    flows.map(({ id }) => [id, changedPictures(input, differences.get(id))] as const),
  );
  const sizeOf = ({ id }: JudgedFlow): number => changes.get(id)?.size ?? 0;
  const pointsAt = new Map<string, string>();
  const shown: JudgedFlow[] = [];
  // The one with the most changes can show the others.
  for (const flow of [...flows].sort((a, b) => sizeOf(b) - sizeOf(a))) {
    const own = changes.get(flow.id);
    const other = shown.find(
      ({ id, judgement }) =>
        own !== undefined &&
        judgement === flow.judgement &&
        [...own].every((change) => changes.get(id)?.has(change)),
    );
    if (other === undefined) shown.push(flow);
    else pointsAt.set(flow.id, other.id);
  }
  return flows.map((flow) => {
    const sameAs = pointsAt.get(flow.id);
    return sameAs === undefined ? flow : { ...flow, sameAs };
  });
}

/** Each picture that became another one. Undefined when more than pictures changed. */
function changedPictures(
  { document }: Case,
  difference: FlowDifference | undefined,
): Set<string> | undefined {
  if (difference?.status !== "changed") return undefined;
  const found = new Set<string>();
  for (const { before, after } of Object.values(difference.variants)) {
    if (before === undefined || after === undefined) return undefined;
    const { steps, fields } = compareFlows(document(before), document(after));
    if (fields.length > 0) return undefined;
    for (const { status, before: old, after: now } of steps) {
      if (status === "same") continue;
      if (status !== "screen" || old === undefined || now === undefined) return undefined;
      if (old.action?.text !== now.action?.text || newMasks(old, now).length > 0) return undefined;
      found.add([old, now].map((step) => step.picture?.pixels ?? step.image).join(" "));
    }
  }
  return found.size > 0 ? found : undefined;
}

/** Pictures of two renderers always differ. */
const samePictures = ({ before, after }: Case): boolean =>
  before.renderer.family === after.renderer.family;

/** What was checked before and isn't anymore. */
function reductions(input: Case): Reduction[] {
  const { before, after, document } = input;
  const found = new Map<string, Reduction>();
  /** The same in several variants is one thing to know. */
  const add = (reduction: Reduction, variant: string): void => {
    const key = JSON.stringify(reduction);
    const known = found.get(key)?.variants ?? [];
    found.set(key, { ...reduction, variants: [...known, variant] });
  };
  const coverage = new Map(after.coverage.map(({ variant, complete }) => [variant, complete]));
  const lost = before.coverage.map(({ variant }) => variant).filter((one) => !coverage.has(one));
  const renamed = new Map(
    Object.entries(after.flows).flatMap(([id, variants]) =>
      Object.values(variants)
        .slice(0, 1)
        .flatMap((flow) => document(flow).renamedFrom ?? [])
        .map((old) => [old, id] as const),
    ),
  );

  for (const [old, variants] of Object.entries(before.flows)) {
    const now = Object.hasOwn(after.flows, old) ? old : renamed.get(old);
    const kept = now === undefined ? undefined : after.flows[now];
    for (const [variant, was] of Object.entries(variants)) {
      // Every flow lost this one: that is said once, below.
      if (!coverage.has(variant)) continue;
      const flow = document(was);
      const about = { flow: now ?? old, title: flow.title };
      const is = kept?.[variant];
      if (is === undefined) {
        const what = !coverage.get(variant)
          ? "not_run"
          : kept === undefined
            ? "flow_removed"
            : "variant_removed";
        add({ what, ...about }, variant);
      } else if (is !== was) {
        for (const reduction of reductionsIn(flow, document(is), samePictures(input))) {
          add({ ...reduction, ...about }, variant);
        }
      }
    }
  }
  // Nobody knows the name of a new flow that failed: it was never recorded.
  const partial = after.coverage.filter(({ complete }) => !complete);
  const named = [...found.values()].some(({ what }) => what === "not_run");
  return [
    ...(partial.length > 0 && !named
      ? [{ what: "not_run" as const, variants: partial.map(({ variant }) => variant) }]
      : []),
    ...(samePictures(input)
      ? []
      : [
          {
            what: "renderer_changed" as const,
            detail: `${before.renderer.family} → ${after.renderer.family}`,
          },
        ]),
    ...(lost.length > 0 ? [{ what: "variant_removed" as const, variants: lost }] : []),
    ...found.values(),
  ];
}

/** What is checked less inside one flow. */
function reductionsIn(before: Flow, after: Flow, pictures: boolean): Reduction[] {
  return compareFlows(before, after, { pictures }).steps.flatMap((change): Reduction[] => {
    const { before: old, after: now, status } = change;
    if (old === undefined) return [];
    if (now === undefined) return [{ what: "step_removed", step: old.name }];
    return [
      ...newMasks(old, now).map(
        ({ reason }): Reduction => ({ what: "mask_added", step: now.name, detail: reason }),
      ),
      ...(old.problem && !now.problem && status !== "screen"
        ? [{ what: "problem_removed" as const, step: now.name, detail: old.problem.text }]
        : []),
    ];
  });
}

/** The parts of a screen that are covered now and were not before. */
const newMasks = (before: Step, after: Step): NonNullable<Step["masks"]> =>
  (after.masks ?? []).filter(
    ({ area }) => !(before.masks ?? []).some((mask) => isInside(area, mask.area)),
  );

/** Areas are rounded to 4 places. */
const ROUNDING = 0.0002;

const isInside = (inner: Area, outer: Area): boolean =>
  inner.x >= outer.x - ROUNDING &&
  inner.y >= outer.y - ROUNDING &&
  inner.x + inner.width <= outer.x + outer.width + ROUNDING &&
  inner.y + inner.height <= outer.y + outer.height + ROUNDING;
