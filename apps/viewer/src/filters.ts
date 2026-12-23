import type { FlowSummary, Search } from "@golden-flows/core";
import { listOf, textOf } from "./address.ts";
import { flagText, human, sentence } from "./format.ts";
import { haystack, termsOf } from "./search.ts";

/** What flows can be filtered by. Any pick within one matches; all of them have to match. */
export const facets = ["kind", "issue", "feature", "condition", "flag", "tag"] as const;
export type Facet = (typeof facets)[number];

export type Filters = Readonly<Record<Facet, readonly string[]>> & {
  readonly q: string;
  /** Whether a flow needs one of the picked tags or all of them. */
  readonly tagmode: "any" | "all";
  /** Also flows that no longer exist. */
  readonly removed: boolean;
};

export function filtersFrom(query: Record<string, unknown>): Filters {
  const picks = Object.fromEntries(facets.map((facet) => [facet, listOf(query[facet])]));
  return {
    ...(picks as Record<Facet, string[]>),
    q: textOf(query["q"]),
    tagmode: textOf(query["tagmode"]) === "all" ? "all" : "any",
    removed: textOf(query["removed"]) === "yes",
  };
}

/** The filters as an address has them. What isn't set is left out. */
export function queryOf(filters: Filters): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  if (filters.q !== "") query["q"] = filters.q;
  for (const facet of facets) if (filters[facet].length > 0) query[facet] = [...filters[facet]];
  if (filters.tagmode === "all" && filters.tag.length > 1) query["tagmode"] = "all";
  if (filters.removed) query["removed"] = "yes";
  return query;
}

export const noFilters: Filters = filtersFrom({});

export const pickCount = (filters: Filters): number =>
  facets.reduce((count, facet) => count + filters[facet].length, 0);

export function toggle(filters: Filters, facet: Facet, value: string): Filters {
  const picked = filters[facet];
  return {
    ...filters,
    [facet]: picked.includes(value) ? picked.filter((one) => one !== value) : [...picked, value],
  };
}

/** Without the last one that is shown as picked. */
export function withoutLast(filters: Filters): Filters {
  const facet = facets.findLast((one) => filters[one].length > 0);
  return facet === undefined ? filters : { ...filters, [facet]: filters[facet].slice(0, -1) };
}

export const featureOf = (id: string): string => id.slice(0, id.indexOf("/"));

const problemsOf = (flow: FlowSummary): number =>
  Math.max(...Object.values(flow.variants).map((variant) => variant.problems));

/** What a flow has in each facet. */
export const valuesOf: Record<Facet, (flow: FlowSummary) => string[]> = {
  kind: (flow) => [flow.kind],
  issue: (flow) => (problemsOf(flow) > 0 ? ["yes"] : []),
  feature: (flow) => [featureOf(flow.id)],
  condition: (flow) =>
    Object.entries(flow.conditions ?? {}).map(([name, value]) => `${human(name)}: ${value}`),
  flag: (flow) =>
    Object.entries(flow.flags ?? {}).map(([name, value]) => `${name} ${flagText(value)}`),
  tag: (flow) => flow.tags ?? [],
};

// "Error path" says what the flow covers, not that the product is broken. What is wrong with the
// product is a known issue.
const kinds: Record<string, string> = { happy: "Happy path", unhappy: "Error path" };

export function labelOf(facet: Facet, value: string): string {
  switch (facet) {
    case "kind":
      return kinds[value] ?? value;
    case "issue":
      return "Has a known issue";
    case "feature":
      return sentence(value);
    case "tag":
      return `#${value}`;
    default:
      return value;
  }
}

export interface Option {
  readonly value: string;
  /** How many flows would show with this picked as well. */
  readonly count: number;
}

/** The flows, their words, and what can be asked of them. */
export class Catalog {
  readonly flows: readonly FlowSummary[];
  readonly #haystacks: ReadonlyMap<string, string>;
  readonly #values: Readonly<Record<Facet, readonly string[]>>;

  constructor(flows: readonly FlowSummary[], words?: Search) {
    this.flows = flows;
    this.#haystacks = new Map(
      flows.map((flow) => [flow.id, haystack(flow, words?.flows[flow.id])]),
    );
    this.#values = Object.fromEntries(
      facets.map((facet) => [facet, orderedValues(flows, facet)]),
    ) as Record<Facet, string[]>;
  }

  find(filters: Filters): FlowSummary[] {
    const terms = termsOf(filters.q);
    return this.flows.filter((flow) => this.#matches(flow, filters, terms));
  }

  /** The options of a facet, in an order that doesn't change while filtering. */
  options(filters: Filters, facet: Facet): Option[] {
    const terms = termsOf(filters.q);
    const needsAll = facet === "tag" && filters.tagmode === "all";
    // Another pick widens a facet, so its own picks don't count, unless every tag is needed.
    const base = needsAll ? filters : { ...filters, [facet]: [] };
    const counts = new Map<string, number>();
    for (const flow of this.flows) {
      if (!this.#matches(flow, base, terms)) continue;
      for (const value of valuesOf[facet](flow)) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return this.#values[facet].map((value) => ({ value, count: counts.get(value) ?? 0 }));
  }

  #matches(flow: FlowSummary, filters: Filters, terms: readonly string[]): boolean {
    if (flow.removed && !filters.removed) return false;
    const text = this.#haystacks.get(flow.id) ?? "";
    if (!terms.every((term) => text.includes(term))) return false;
    return facets.every((facet) => {
      const wanted = filters[facet];
      if (wanted.length === 0) return true;
      const has = valuesOf[facet](flow);
      return facet === "tag" && filters.tagmode === "all"
        ? wanted.every((value) => has.includes(value))
        : wanted.some((value) => has.includes(value));
    });
  }
}

/** By name, except tags: the most used first, because there are many. */
function orderedValues(flows: readonly FlowSummary[], facet: Facet): string[] {
  const counts = new Map<string, number>();
  for (const flow of flows) {
    for (const value of valuesOf[facet](flow)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const byName = (a: string, b: string): number => a.localeCompare(b, "en");
  return [...counts.keys()].sort((a, b) =>
    facet === "tag" ? (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || byName(a, b) : byName(a, b),
  );
}
