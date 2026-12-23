import type { FlowSummary, Index } from "@golden-flows/core";
import { useMemo, useSyncExternalStore } from "react";
import { useIndex, useReport } from "./line.ts";

// Which changes of a pull request someone has looked at, kept in this browser. A mark is about what
// was seen: when a push changes the flow again, it is gone.

const listeners = new Set<() => void>();
/** For a private window, where nothing can be kept. */
const unsaved = new Map<string, string>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab.
  addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", listener);
  };
}

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? "{}";
  } catch {
    return unsaved.get(key) ?? "{}";
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    unsaved.set(key, value);
  }
  for (const listener of listeners) listener();
}

function parse(text: string): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(text);
    return typeof saved === "object" && saved !== null ? { ...saved } : {};
  } catch {
    return {};
  }
}

/** What a flow looks like now: another change gives another mark. */
const markOf = ({ variants }: Pick<FlowSummary, "variants">): string =>
  Object.values(variants)
    .map(({ history }) => history.slice(0, 12))
    .join(" ");

export interface Seen {
  readonly has: (flow: string) => boolean;
  readonly toggle: (flow: string) => void;
}

export function useSeen(): Seen {
  const index = useIndex();
  const report = useReport();
  const key = keyOf(index);
  const saved = useSyncExternalStore(subscribe, () => read(key));
  return useMemo(() => {
    const marks = parse(saved);
    const flows = new Map(index.flows.map((flow) => [flow.id, markOf(flow)]));
    const same = new Map(report?.flows.map(({ id, sameAs }) => [id, sameAs]));
    const isMarked = (id: string | undefined): boolean =>
      id !== undefined && marks[id] !== undefined && marks[id] === flows.get(id);
    // Whoever has seen the change has seen it in every flow that has only that one.
    const has = (id: string): boolean => isMarked(id) || isMarked(same.get(id));
    return {
      has,
      toggle: (id) => {
        const { [id]: _, [same.get(id) ?? id]: __, ...others } = marks;
        write(key, JSON.stringify(has(id) ? others : { ...others, [id]: flows.get(id) }));
      },
    };
  }, [saved, key, index, report]);
}

const keyOf = ({ project, line }: Index): string => `golden-flows:seen:${project.id}:${line}`;
