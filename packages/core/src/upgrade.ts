import type { Flow } from "./generated/flow.ts";
import { isObject } from "./schema.ts";

/** The version of the format this package writes. */
export const FORMAT_VERSION = 2 satisfies Flow["schema"];

/** The versions it reads. 0 is a flow from before the format had a version. */
const READABLE_FLOW_VERSIONS: readonly unknown[] = [0, 1, FORMAT_VERSION];

/** What the version of a document is, or undefined when it isn't one this package reads. */
export function flowVersion(document: Readonly<Record<string, unknown>>): number | undefined {
  const version = document["schema"] ?? (Object.hasOwn(document, "flow") ? 0 : undefined);
  return READABLE_FLOW_VERSIONS.includes(version) ? (version as number) : undefined;
}

/**
 * A flow of an older version, in the shape of the current one. It only moves what it recognises:
 * anything malformed is left in place for the schema to name.
 *
 * - Version 0 called things `flow`, `golden` and `next`, and had no feature or kind. The feature
 *   comes from where the file is. A missing kind becomes `happy`, the meaning it had then.
 * - Version 1 had actions as texts, with their hotspots in a separate list, and a known issue as text.
 * - Both allowed several actions on a screen. They become one, at the place of the first that has one.
 */
export function upgradeFlow(
  document: Readonly<Record<string, unknown>>,
  feature?: string,
): Record<string, unknown> {
  const { flow: oldName, steps, ...rest } = document;
  return withoutEmpty({
    ...rest,
    schema: FORMAT_VERSION,
    feature: rest["feature"] ?? feature,
    name: rest["name"] ?? oldName,
    kind: rest["kind"] ?? "happy",
    steps: Array.isArray(steps) ? steps.map(upgradeStep) : steps,
  });
}

function upgradeStep(step: unknown): unknown {
  if (!isObject(step)) return step;
  const { golden, next, hotspots, problem, ...rest } = step;
  const { actions: given, ...kept } = rest;
  const actions = given ?? next ?? [];
  const known = Array.isArray(actions) && actions.every((action) => typeof action === "string");
  return withoutEmpty({
    ...kept,
    image: rest["image"] ?? golden,
    problem: typeof problem === "string" && problem !== "" ? { text: problem } : problem,
    ...(known ? { action: joined(actions, hotspots) } : { actions }),
  });
}

function joined(actions: readonly string[], hotspots: unknown): unknown {
  if (actions.length === 0) return undefined;
  const text = actions.join(" → ");
  const places = Array.isArray(hotspots) ? hotspots.filter(isObject) : [];
  const [place] = places.sort((a, b) => Number(a["action"]) - Number(b["action"]));
  if (place === undefined) return { text };
  const { action: _, ...area } = place;
  return { text, hotspot: area };
}

/** Old versions wrote `null` or an empty text for something a flow doesn't have. */
function withoutEmpty(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
}
