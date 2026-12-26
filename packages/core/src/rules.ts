import { axisProblems } from "./axes.ts";
import type { Build } from "./generated/build.ts";
import type { Bundle } from "./generated/bundle.ts";
import type { Flow } from "./generated/flow.ts";
import type { History } from "./generated/history.ts";
import type { Index } from "./generated/index.ts";
import type { Projects } from "./generated/projects.ts";
import type { Pulls } from "./generated/pulls.ts";
import type { Report } from "./generated/report.ts";
import { verdictOf } from "./judge.ts";
import type { Problem } from "./schema.ts";

// What a schema can't say. Each function gets a document that already fits its schema.

/** Fractions are rounded to 4 places, so an area at the edge can end a little past it. */
const ROUNDING = 0.0002;

interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function areaProblems(area: Area, path: string): Problem[] {
  const problems: Problem[] = [];
  if (area.x + area.width > 1 + ROUNDING) {
    problems.push({ path, message: "ends past the right edge of the picture" });
  }
  if (area.y + area.height > 1 + ROUNDING) {
    problems.push({ path, message: "ends past the bottom edge of the picture" });
  }
  return problems;
}

/** `<feature>/<name>`: what a flow is called everywhere outside its own document. */
export function flowId(flow: Pick<Flow, "feature" | "name">): string {
  return `${flow.feature}/${flow.name}`;
}

export function flowProblems(flow: Flow): Problem[] {
  const problems: Problem[] = [];
  if (flow.renamedFrom?.includes(flowId(flow))) {
    problems.push({ path: "$.renamedFrom", message: "has the flow's own address" });
  }
  for (const [index, step] of flow.steps.entries()) {
    const path = `$.steps[${index}]`;
    if (index === flow.steps.length - 1 && step.action !== undefined) {
      problems.push({
        path: `${path}.action`,
        message: "must not be there on the last step: add a step for the screen it leads to",
      });
    }
    if (step.action?.hotspot !== undefined) {
      problems.push(...areaProblems(step.action.hotspot, `${path}.action.hotspot`));
    }
    for (const [at, mask] of (step.masks ?? []).entries()) {
      problems.push(...areaProblems(mask.area, `${path}.masks[${at}].area`));
    }
  }
  return problems;
}

type WithVariants = Pick<Bundle, "axes" | "variants" | "defaultVariant">;

function unknownVariant(document: WithVariants, variant: string, path: string): Problem[] {
  return Object.hasOwn(document.variants, variant)
    ? []
    : [{ path, message: `"${variant}" is not one of the variants` }];
}

function variantProblems(document: WithVariants): Problem[] {
  return [
    ...axisProblems(document),
    ...unknownVariant(document, document.defaultVariant, "$.defaultVariant"),
  ];
}

export const bundleProblems: (bundle: Bundle) => Problem[] = variantProblems;

export function buildProblems(build: Build): Problem[] {
  const problems = variantProblems(build);
  const covered = new Set<string>();
  for (const [index, { variant }] of build.coverage.entries()) {
    const path = `$.coverage[${index}].variant`;
    problems.push(...unknownVariant(build, variant, path));
    if (covered.has(variant)) problems.push({ path, message: `"${variant}" is there twice` });
    covered.add(variant);
  }
  for (const [id, documents] of Object.entries(build.flows)) {
    for (const variant of Object.keys(documents)) {
      if (!covered.has(variant)) {
        problems.push({
          path: `$.flows[${JSON.stringify(id)}]`,
          message: `has the variant "${variant}", which coverage doesn't list`,
        });
      }
    }
  }
  if (build.ancestors.includes(build.commit.sha)) {
    problems.push({ path: "$.ancestors", message: "has the build's own commit" });
  }
  return problems;
}

export function indexProblems(index: Index): Problem[] {
  const problems = variantProblems(index);
  const builds = index.versions.map((version) => version.build);
  if (new Set(builds).size < builds.length) {
    problems.push({ path: "$.versions", message: "has the same build twice" });
  }
  let previous = "";
  for (const [at, flow] of index.flows.entries()) {
    const path = `$.flows[${at}]`;
    if (flow.id <= previous) {
      problems.push({ path: `${path}.id`, message: "must come after the flow before it" });
    }
    previous = flow.id;
    for (const [variant, summary] of Object.entries(flow.variants)) {
      const inside = `${path}.variants[${JSON.stringify(variant)}]`;
      problems.push(...unknownVariant(index, variant, inside));
      problems.push(...orderProblems(summary.versions, `${inside}.versions`));
      const newest = summary.versions.at(-1) ?? 0;
      if (newest >= index.versions.length) {
        problems.push({ path: `${inside}.versions`, message: `${newest} is not a version` });
      }
    }
  }
  return problems;
}

export function projectsProblems({ projects }: Projects): Problem[] {
  const seen = new Set<string>();
  return projects.flatMap(({ id }, at) => {
    if (seen.has(id)) return [{ path: `$.projects[${at}].id`, message: `${id} is there twice` }];
    seen.add(id);
    return [];
  });
}

export function pullsProblems({ pulls }: Pulls): Problem[] {
  const problems: Problem[] = [];
  const seen = new Set<number>();
  for (const [at, { number, updated }] of pulls.entries()) {
    const path = `$.pulls[${at}]`;
    if (seen.has(number)) {
      problems.push({ path: `${path}.number`, message: `${number} is there twice` });
    }
    seen.add(number);
    const before = pulls[at - 1];
    if (before !== undefined && Date.parse(updated) > Date.parse(before.updated)) {
      problems.push({
        path: `${path}.updated`,
        message: "must not be newer than the one before it",
      });
    }
  }
  return problems;
}

/** A verdict that hides something is worse than none. */
export function reportProblems(report: Report): Problem[] {
  const problems: Problem[] = [];
  const worst = verdictOf(report);
  if (report.verdict !== worst) {
    problems.push({ path: "$.verdict", message: `must be ${worst}, the worst that is in it` });
  }
  const shown = new Set(report.flows.filter((flow) => !flow.sameAs).map(({ id }) => id));
  for (const [at, { sameAs }] of report.flows.entries()) {
    if (sameAs === undefined || shown.has(sameAs)) continue;
    problems.push({
      path: `$.flows[${at}].sameAs`,
      message: `${sameAs} is not a flow that shows its own change`,
    });
  }
  return problems;
}

export function historyProblems(history: History): Problem[] {
  const problems = orderProblems(
    history.entries.map((entry) => entry.version),
    "$.entries",
  );
  for (const [index, entry] of history.entries.entries()) {
    if ((entry.document === undefined) !== (entry.removed === true)) {
      problems.push({
        path: `$.entries[${index}]`,
        message: "needs either a document or removed",
      });
    }
  }
  if (history.entries.every((entry) => entry.removed === true)) {
    problems.push({ path: "$.entries", message: "the flow never exists" });
  }
  return problems;
}

function orderProblems(versions: readonly number[], path: string): Problem[] {
  const ordered = versions.every(
    (version, index) => index === 0 || version > (versions[index - 1] ?? 0),
  );
  return ordered ? [] : [{ path, message: "must be oldest first" }];
}
