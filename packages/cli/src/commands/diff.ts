import {
  changesBetween,
  compareFlows,
  type FlowChange,
  type Index,
  paths,
  pullLine,
  readHistory,
  readIndex,
  type StepChange,
} from "@golden-flows/core";
import { mapInTurns, readDocument, readStoredFlow } from "@golden-flows/store";
import { exit, Failure } from "../failure.ts";
import type { Project } from "../project.ts";
import { count } from "../publish.ts";

interface Changed {
  readonly id: string;
  readonly variant: string;
  readonly title: string;
  readonly change: FlowChange;
}

const headings = { changed: "Changed", new: "New", removed: "Removed" } as const;
const stepTexts: Record<StepChange["status"], string> = {
  added: "new screen",
  removed: "screen removed",
  screen: "screen changed",
  action: "action changed",
  notes: "notes changed",
  same: "no change",
};

/** What changed between two versions of the main line, as Markdown. */
export async function diff(
  project: Project,
  from: string,
  to: string | undefined,
): Promise<string> {
  const index = await readDocument(project.store, paths.index("main"), readIndex);
  if (index === undefined)
    throw new Failure("The store has no builds yet. Run: golden-flows build");
  const older = findVersion(index, from);
  const newer = to === undefined ? index.versions.length - 1 : findVersion(index, to);
  if (older > newer) {
    throw new Failure(`${from} is newer than ${to}. Give the older one first.`, exit.usage);
  }
  return report(project, index, older, newer);
}

/** What a pull request changes, as Markdown. */
export async function diffPull(project: Project, number: number): Promise<string> {
  const index = await readDocument(project.store, paths.index(pullLine(number)), readIndex);
  if (index === undefined) throw new Failure(`The store has no pull request ${number}.`);
  return report(project, index, 0, 1);
}

async function report(
  project: Project,
  index: Index,
  older: number,
  newer: number,
): Promise<string> {
  const changes = await changesOf(project, index, older, newer);
  const lines = [
    `# What changed: ${index.versions[older]?.label} → ${index.versions[newer]?.label}`,
    "",
  ];
  if (changes.length === 0) lines.push("Nothing.");
  for (const status of ["changed", "new", "removed"] as const) {
    const some = changes.filter(({ change }) => change.status === status);
    if (some.length === 0) continue;
    lines.push(`## ${headings[status]} (${some.length})`, "");
    for (const { id, variant, title, change } of some) {
      const where = variant === index.defaultVariant ? id : `${id}, ${variant}`;
      lines.push(
        `- **${title}** (\`${where}\`)${status === "changed" ? "" : `: ${count(change.steps.length, "screen")}`}`,
      );
      if (status !== "changed") continue;
      if (change.fields.length > 0) lines.push(`  - ${change.fields.join(" and ")} changed`);
      for (const step of change.steps) {
        if (step.status === "same") continue;
        const name = (step.after ?? step.before)?.name.replaceAll("_", " ");
        lines.push(`  - ${step.number}. ${name}: ${stepTexts[step.status]}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

async function changesOf(
  project: Project,
  index: Index,
  older: number,
  newer: number,
): Promise<Changed[]> {
  const { store } = project;
  const pictures =
    index.versions[older]?.renderer.family === index.versions[newer]?.renderer.family;
  const differences = await changesBetween(index, older, newer, async (id) => {
    const history = await readDocument(store, paths.document(id), readHistory);
    if (history === undefined)
      throw new Failure("The index is out of date. Run: golden-flows reindex");
    return history;
  });
  const read = async (id: string | undefined) =>
    id === undefined ? undefined : readStoredFlow(store, id);
  const pairs = differences.flatMap(({ flow, variants }) =>
    Object.entries(variants).map(([variant, pair]) => ({ flow, variant, ...pair })),
  );
  const changes = await mapInTurns(pairs, async ({ flow, variant, before, after }) => {
    const [older, newer] = await Promise.all([read(before), read(after)]);
    const change = compareFlows(older, newer, { pictures });
    return { id: flow.id, variant, title: flow.title, change };
  });
  return changes.filter(({ change }) => change.status !== "same");
}

/** A version by its label, one of its releases, or the start of its commit. */
function findVersion(index: Index, name: string): number {
  const found = index.versions.findLastIndex(
    ({ label, releases, commit }) =>
      label === name || releases?.includes(name) || (name.length >= 4 && commit.startsWith(name)),
  );
  if (found >= 0) return found;
  const known = index.versions
    .slice(-5)
    .map(({ label }) => label)
    .join(", ");
  throw new Failure(`"${name}" is not a version. The newest are: ${known}`, exit.usage);
}
