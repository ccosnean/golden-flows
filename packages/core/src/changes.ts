import type { Flow, Step } from "./generated/flow.ts";

/** What happened to a screen between two versions, worst first. */
export type StepStatus = "added" | "removed" | "screen" | "action" | "notes" | "same";

export interface StepChange {
  readonly status: StepStatus;
  /** Missing for a new screen. */
  readonly before?: Step;
  /** Missing for a removed screen. */
  readonly after?: Step;
  /** Where it is, from 1: in the newer version, or in the older one when it was removed. */
  readonly number: number;
}

export type FlowStatus = "new" | "removed" | "changed" | "same";

export interface FlowChange {
  readonly status: FlowStatus;
  readonly steps: readonly StepChange[];
  /** What else changed, outside the screens. */
  readonly fields: readonly ("title" | "entry" | "outcome")[];
}

export interface CompareOptions {
  /**
   * False when the two were drawn by different renderers. Their pictures always differ then, so only
   * the rest is compared.
   */
  readonly pictures?: boolean;
}

/** What a picture shows, whatever wrote its file. */
export function pictureKey(step: Step): string {
  const { picture } = step;
  return picture === undefined
    ? step.image
    : `${picture.width}x${picture.height}:${picture.pixels}`;
}

/** Whether the action before this step changed nothing a person can see. */
export function sameScreen(before: Step | undefined, step: Step): boolean {
  return before !== undefined && pictureKey(before) === pictureKey(step);
}

const actionOf = (step: Step): string => step.action?.text ?? "";

/** Everything a person follows in a flow, without its pictures. */
export function journeyKey(flow: Flow): string {
  return JSON.stringify([
    flow.title,
    flow.entry ?? "",
    flow.steps.map((step) => [step.name, actionOf(step)]),
  ]);
}

/** The pictures of a flow. */
export function picturesKey(flow: Flow): string {
  return JSON.stringify(flow.steps.map(pictureKey));
}

export function compareFlows(
  before: Flow | undefined,
  after: Flow | undefined,
  options: CompareOptions = {},
): FlowChange {
  const steps = compareSteps(before?.steps ?? [], after?.steps ?? [], options);
  if (before === undefined || after === undefined) {
    const status = before === undefined ? (after === undefined ? "same" : "new") : "removed";
    return { status, steps, fields: [] };
  }
  const fields = (["title", "entry", "outcome"] as const).filter(
    (field) => before[field] !== after[field],
  );
  const changed = fields.length > 0 || steps.some((step) => step.status !== "same");
  return { status: changed ? "changed" : "same", steps, fields };
}

/**
 * The steps of two versions lined up by name and in order (the longest common subsequence), so a
 * step added in the middle is one new screen and not a change of every screen after it.
 */
export function compareSteps(
  before: readonly Step[],
  after: readonly Step[],
  options: CompareOptions = {},
): StepChange[] {
  const left = keyed(before);
  const right = keyed(after);
  // common[i][j]: how many steps the ends of both lists, from i and from j, have in common.
  const common = left.map(() => new Array<number>(right.length + 1).fill(0));
  common.push(new Array<number>(right.length + 1).fill(0));
  const at = (i: number, j: number): number => common[i]?.[j] ?? 0;
  for (let i = left.length - 1; i >= 0; i--) {
    const row = common[i] ?? [];
    for (let j = right.length - 1; j >= 0; j--) {
      row[j] =
        left[i]?.key === right[j]?.key
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }

  const changes: StepChange[] = [];
  let i = 0;
  let j = 0;
  for (;;) {
    const old = left[i]?.step;
    const now = right[j]?.step;
    if (old === undefined && now === undefined) return changes;
    if (old !== undefined && now !== undefined && left[i]?.key === right[j]?.key) {
      changes.push({ status: statusOf(old, now, options), before: old, after: now, number: j + 1 });
      i++;
      j++;
    } else if (now !== undefined && (old === undefined || at(i, j + 1) >= at(i + 1, j))) {
      changes.push({ status: "added", after: now, number: j + 1 });
      j++;
    } else if (old !== undefined) {
      changes.push({ status: "removed", before: old, number: i + 1 });
      i++;
    }
  }
}

/** A name can repeat within a flow: the second `home` is matched with the second `home`. */
function keyed(steps: readonly Step[]): { key: string; step: Step }[] {
  const seen = new Map<string, number>();
  return steps.map((step) => {
    const count = (seen.get(step.name) ?? 0) + 1;
    seen.set(step.name, count);
    return { key: `${step.name}#${count}`, step };
  });
}

function statusOf(before: Step, after: Step, options: CompareOptions): StepStatus {
  if (options.pictures !== false && pictureKey(before) !== pictureKey(after)) return "screen";
  if (actionOf(before) !== actionOf(after)) return "action";
  const notes = (step: Step): string => JSON.stringify([step.note, step.problem?.text]);
  return notes(before) === notes(after) ? "same" : "notes";
}
