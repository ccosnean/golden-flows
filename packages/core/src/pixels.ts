import type { Area } from "./generated/flow.ts";

/** A decoded picture: 4 bytes per pixel (red, green, blue, alpha), row by row. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array | Uint8ClampedArray;
}

export interface PixelChange {
  /** Of both pictures together, when their sizes differ. */
  readonly width: number;
  readonly height: number;
  /** How many pixels differ. */
  readonly changed: number;
  /** 1 for each pixel that differs, row by row. */
  readonly mask: Uint8Array;
  /** Where they are, as fractions of the picture. Changes close together are one area. */
  readonly areas: readonly Area[];
}

/** Changes are grouped in squares of this many pixels. */
const CELL = 8;
/** Squares up to this far apart belong to the same area. */
const REACH = 2;
/** Space around an area, so its outline doesn't cover the change. */
const PADDING = 4;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Finds every pixel that differs. Exact: a tolerance would let small changes add up unseen. */
export function comparePixels(before: Pixels, after: Pixels): PixelChange {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const mask = new Uint8Array(width * height);
  const cells = new Uint8Array(columns * rows);
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (samePixel(before, after, x, y)) continue;
      mask[y * width + x] = 1;
      cells[Math.floor(y / CELL) * columns + Math.floor(x / CELL)] = 1;
      changed++;
    }
  }
  const areas = mergeOverlapping(groupCells(cells, columns, rows)).map((box) =>
    fractionOf(box, width, height),
  );
  return { width, height, changed, mask, areas };
}

function samePixel(before: Pixels, after: Pixels, x: number, y: number): boolean {
  const inBefore = x < before.width && y < before.height;
  const inAfter = x < after.width && y < after.height;
  if (!inBefore || !inAfter) return !inBefore && !inAfter;
  const a = (y * before.width + x) * 4;
  const b = (y * after.width + x) * 4;
  return (
    before.data[a] === after.data[b] &&
    before.data[a + 1] === after.data[b + 1] &&
    before.data[a + 2] === after.data[b + 2] &&
    before.data[a + 3] === after.data[b + 3]
  );
}

function groupCells(cells: Uint8Array, columns: number, rows: number): Box[] {
  const seen = new Uint8Array(cells.length);
  const boxes: Box[] = [];
  for (let start = 0; start < cells.length; start++) {
    if (cells[start] === 0 || seen[start] === 1) continue;
    const box: Box = { left: columns, top: rows, right: 0, bottom: 0 };
    const queue = [start];
    seen[start] = 1;
    for (let cell = queue.pop(); cell !== undefined; cell = queue.pop()) {
      const x = cell % columns;
      const y = Math.floor(cell / columns);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
      for (let ny = Math.max(0, y - REACH); ny <= Math.min(rows - 1, y + REACH); ny++) {
        for (let nx = Math.max(0, x - REACH); nx <= Math.min(columns - 1, x + REACH); nx++) {
          const next = ny * columns + nx;
          if (cells[next] === 0 || seen[next] === 1) continue;
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    boxes.push({
      left: box.left * CELL - PADDING,
      top: box.top * CELL - PADDING,
      right: (box.right + 1) * CELL + PADDING,
      bottom: (box.bottom + 1) * CELL + PADDING,
    });
  }
  return boxes;
}

function mergeOverlapping(boxes: readonly Box[]): Box[] {
  const merged: Box[] = [];
  for (const box of boxes) {
    let current = box;
    // The larger box can reach others that were apart before, so look again after each merge.
    for (;;) {
      const at = merged.findIndex((other) => overlaps(other, current));
      const other = merged[at];
      if (other === undefined) break;
      merged.splice(at, 1);
      current = {
        left: Math.min(current.left, other.left),
        top: Math.min(current.top, other.top),
        right: Math.max(current.right, other.right),
        bottom: Math.max(current.bottom, other.bottom),
      };
    }
    merged.push(current);
  }
  return merged.sort((a, b) => a.top - b.top || a.left - b.left);
}

const overlaps = (a: Box, b: Box): boolean =>
  a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;

function fractionOf(box: Box, width: number, height: number): Area {
  const left = Math.max(0, box.left);
  const top = Math.max(0, box.top);
  return {
    x: left / width,
    y: top / height,
    width: (Math.min(width, box.right) - left) / width,
    height: (Math.min(height, box.bottom) - top) / height,
  };
}
