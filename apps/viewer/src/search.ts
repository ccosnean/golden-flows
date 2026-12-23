import type { FlowSummary, Search } from "@golden-flows/core";
import { flagText, human } from "./format.ts";

/** `pay "card declined"` → `pay`, `card declined`: quotes keep words together. */
export function termsOf(query: string): string[] {
  return [...query.toLowerCase().matchAll(/"([^"]+)"|([^\s"]+)/g)].map(
    ([, phrase, word]) => phrase ?? word ?? "",
  );
}

export interface Hit {
  /** The step, from 1. None for where the flow starts and how it ends. */
  readonly number?: number;
  readonly text: string;
}

/** Everything about a flow a person could search for. `words` arrive later than the list. */
export function haystack(flow: FlowSummary, words: Search["flows"][string] | undefined): string {
  const parts = [
    flow.title,
    flow.id,
    human(flow.id),
    ...(flow.tags ?? []),
    ...Object.entries(flow.flags ?? {}).map(([name, value]) => `${human(name)} ${flagText(value)}`),
    ...Object.keys(flow.flags ?? {}),
    ...Object.entries(flow.conditions ?? {}).map(([name, value]) => `${human(name)}: ${value}`),
    words?.entry,
    words?.outcome,
    ...(words?.steps ?? []).flatMap((step) => [
      human(step.name),
      step.action,
      step.note,
      step.problem,
    ]),
  ];
  return parts.join("\n").toLowerCase();
}

/** The first texts of each step that have one of the terms, to show under a card. */
export function hitsIn(
  words: Search["flows"][string] | undefined,
  terms: readonly string[],
): Hit[] {
  if (terms.length === 0) return [];
  const first = (texts: readonly (string | undefined)[]): string | undefined =>
    texts.find((text) => terms.some((term) => text?.toLowerCase().includes(term)));
  const around = first([words?.entry, words?.outcome]);
  const inSteps = (words?.steps ?? []).flatMap((step, index) => {
    const text = first([human(step.name), step.action, step.note, step.problem]);
    return text === undefined ? [] : [{ number: index + 1, text }];
  });
  return around === undefined ? inSteps : [...inSteps, { text: around }];
}

/** A text cut where a term starts and ends. Odd positions are the terms. */
export function splitAt(text: string, terms: readonly string[]): string[] {
  const wanted = terms.filter((term) => term !== "").sort((a, b) => b.length - a.length);
  if (wanted.length === 0) return [text];
  const pattern = wanted.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return text.split(new RegExp(`(${pattern})`, "gi"));
}
