// Moves the keyboard focus between the things a page is a list of: its elements with `data-item`.

export type Direction = "next" | "previous" | "up" | "down";

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The place in `boxes` of the one above or below, closest to straight up or down. */
export function besides(boxes: readonly Box[], at: number, direction: "up" | "down"): number {
  const from = boxes[at];
  if (from === undefined) return -1;
  const middle = (box: Box): number => box.left + box.width / 2;
  const distance = (box: Box): number =>
    direction === "down" ? box.top - (from.top + from.height) : from.top - (box.top + box.height);
  let best = -1;
  let least = Number.POSITIVE_INFINITY;
  for (const [position, box] of boxes.entries()) {
    // Rows first: something nearer in height always wins over something straighter.
    const away = distance(box) * 1000 + Math.abs(middle(box) - middle(from));
    if (distance(box) >= 0 && away < least) {
      best = position;
      least = away;
    }
  }
  return best;
}

/** Those of the page, or of what lies on top of it. */
function items(): HTMLElement[] {
  const place = document.querySelector("dialog[open]") ?? document.getElementById("main");
  return [...(place?.querySelectorAll<HTMLElement>("[data-item]") ?? [])];
}

function moveTo(item: HTMLElement | undefined): boolean {
  if (item === undefined) return false;
  item.focus({ preventScroll: true });
  item.scrollIntoView({ block: "nearest" });
  return true;
}

export const focusFirst = (): boolean => moveTo(items()[0]);

export const focusItem = (name: string): boolean =>
  moveTo(items().find((item) => item.dataset["item"] === name));

const firstSeen = (all: readonly HTMLElement[]): HTMLElement | undefined =>
  all.find((item) => item.getBoundingClientRect().top >= 0) ?? all[0];

/** The name of the one with the focus. */
export const focusedItem = (): string | undefined =>
  items().find((item) => item.contains(document.activeElement))?.dataset["item"];

/** False when there is nowhere to go, so the key can do what it does otherwise. */
export function moveFocus(direction: Direction): boolean {
  const all = items();
  const at = all.findIndex((item) => item.contains(document.activeElement));
  if (direction === "next" || direction === "previous") {
    // Without a place to start from: the first one a person can see.
    if (at < 0) return moveTo(firstSeen(all));
    moveTo(all[at + (direction === "next" ? 1 : -1)]);
    return true;
  }
  if (at < 0) return direction === "down" && moveTo(firstSeen(all));
  const boxes = all.map((item) => item.getBoundingClientRect());
  return moveTo(all[besides(boxes, at, direction)]);
}
