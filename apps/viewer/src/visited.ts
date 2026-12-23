// The list someone came from, so a flow page can go back to it and on to the next flow in it. Kept for
// the tab, so opening the page again goes on where it was. An address opened on its own works too.

/** A flow in a list, and the variants it is there for. All of them when it doesn't say. */
export interface Stop {
  readonly id: string;
  readonly variants?: readonly string[];
}

interface Visited {
  /** `main`, or `pull-<number>`: a list of one says nothing about the other. */
  readonly line: string;
  readonly page: "flows" | "changes";
  readonly flows: readonly Stop[];
  readonly query: Record<string, string | string[]>;
}

const KEY = "golden-flows:list";
let list: Visited | undefined = readList();
let opened: string | undefined;

function readList(): Visited | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Visited | null;
    return Array.isArray(saved?.flows) ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function rememberList(visited: Visited): void {
  list = visited;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(visited));
  } catch {
    // A private window: it lasts until the page is opened again.
  }
}

/** The list to go back to from a flow of `line`. */
export function listFrom(line: string): Pick<Visited, "page" | "flows" | "query"> {
  if (list?.line === line) return list;
  // What someone wants of a pull request is what it changes.
  return { page: line === "main" ? "flows" : "changes", flows: [], query: {} };
}

export const rememberFlow = (id: string): void => {
  opened = id;
};
/** The flow that was open before, once. */
export function takeOpened(): string | undefined {
  const id = opened;
  opened = undefined;
  return id;
}

export interface Neighbours {
  readonly position: number;
  readonly count: number;
  readonly previous: string | undefined;
  readonly next: string | undefined;
}

/** Where a flow is in the list someone came from, or among `all` when it isn't in that. */
export function neighboursOf(
  id: string,
  all: readonly string[],
  visited: readonly string[],
): Neighbours | undefined {
  const flows = visited.includes(id) ? visited : all;
  const at = flows.indexOf(id);
  if (at < 0) return undefined;
  return { position: at + 1, count: flows.length, previous: flows[at - 1], next: flows[at + 1] };
}

let peeking = false;

/** Someone looks into a flow from the list, to go right back to it. */
export const startPeek = (): void => {
  peeking = true;
};
/** Whether they did, once. */
export function endPeek(): boolean {
  const was = peeking;
  peeking = false;
  return was;
}
