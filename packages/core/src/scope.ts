import type { Ref } from "./generated/ref.ts";
import { fits } from "./pattern.ts";

export type Scope = NonNullable<Ref["scope"]>;
export type ScopePattern = Scope["now"][number];

export interface ReadScope {
  /** Empty when no flow may change. */
  readonly patterns: readonly ScopePattern[];
  /** Lines that could not be read. Nothing they meant is in the scope. */
  readonly unread: readonly string[];
}

const block = /^[ \t]*```[ \t]*flows[ \t]*\r?\n([\s\S]*?)^[ \t]*```/gm;
const line = /^(?:[-*] )?`?([a-z0-9_*]+(?:\/[a-z0-9_*]+)?)`?(?:\s*(?::|\s[-–—]\s)\s*(.*))?$/;

/**
 * What a pull request says it changes: a block of code called `flows` in its description, with a
 * pattern and a reason on each line, or `none`. Undefined when it has no such block.
 *
 *     ```flows
 *     checkout/*: The cart says what delivery costs
 *     ```
 */
export function readScope(description: string): ReadScope | undefined {
  const lines = [...description.matchAll(block)]
    .flatMap(([, text = ""]) => text.split(/\r?\n/))
    .map((text) => text.trim())
    .filter((text) => text !== "");
  if (lines.length === 0) return undefined;
  const patterns = new Map<string, ScopePattern>();
  const unread: string[] = [];
  for (const text of lines) {
    if (/^(?:[-*] )?none$/i.test(text)) continue;
    const [, name = "", reason = ""] = line.exec(text) ?? [];
    if (name === "") {
      unread.push(text.slice(0, 200));
      continue;
    }
    // A feature by its name is every flow in it.
    const pattern = /[/*]/.test(name) ? name : `${name}/*`;
    patterns.set(pattern, { pattern, ...(reason !== "" && { reason }) });
  }
  return { patterns: [...patterns.values()], unread };
}

/** The scope of a pull request after its description was read again. */
export function nextScope(
  before: Pick<Ref, "scope"> | undefined,
  read: ReadScope | undefined,
): Scope | undefined {
  if (read === undefined) return before?.scope;
  const { patterns, unread } = read;
  const known = before?.scope;
  return {
    now: [...patterns],
    first: known?.first ?? [...patterns],
    // Recorded before without one: whoever wrote it had seen what changes.
    ...((known?.late || (before !== undefined && known === undefined)) && { late: true }),
    ...(unread.length > 0 && { unread: [...unread] }),
  };
}

/** The patterns that let more change than what was said first. */
export const widenedBy = ({ now, first }: Scope): string[] => {
  const before = first.map(({ pattern }) => pattern);
  return now.map(({ pattern }) => pattern).filter((pattern) => !fits(pattern, before));
};
