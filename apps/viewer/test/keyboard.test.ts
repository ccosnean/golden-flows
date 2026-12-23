import { expect, it } from "vitest";
import { besides } from "../src/focus.ts";
import { keyOf } from "../src/shortcuts.ts";
import { neighboursOf } from "../src/visited.ts";

const press = (key: string, code: string, held: Partial<Record<Held, true>> = {}) => ({
  ...{ shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
  ...held,
  ...{ key, code },
});
type Held = "shiftKey" | "altKey" | "ctrlKey" | "metaKey";

it("knows a letter by its place where the keyboard has no Latin letters", () => {
  expect(keyOf(press("J", "KeyJ"))).toBe("j");
  expect(keyOf(press("ت", "KeyJ"))).toBe("j");
  expect(keyOf(press("١", "Digit1"))).toBe("1");
  // Another layout moves the letters: what is printed on the key counts.
  expect(keyOf(press("w", "KeyZ"))).toBe("w");
  expect(keyOf(press("ArrowLeft", "ArrowLeft"))).toBe("ArrowLeft");
  expect(keyOf(press("é", "Semicolon"))).toBe("é");
});

it("takes the two keys right of P for older and newer on every layout", () => {
  expect(keyOf(press("[", "BracketLeft"))).toBe("[");
  expect(keyOf(press("ü", "BracketLeft"))).toBe("[");
  expect(keyOf(press("Dead", "BracketLeft"))).toBe("[");
  expect(keyOf(press("+", "BracketRight"))).toBe("]");
  // Where search is on one of them, search wins.
  expect(keyOf(press("/", "BracketLeft"))).toBe("/");
});

it("names the keys that are held, and leaves the browser its own", () => {
  const shift = { shiftKey: true } as const;
  expect(keyOf(press("F", "KeyF", shift))).toBe("shift+f");
  expect(keyOf(press(" ", "Space", shift))).toBe("shift+ ");
  expect(keyOf(press("?", "Slash", shift))).toBe("?");
  // Alt makes another letter of it on a Mac.
  expect(keyOf(press("Ï", "KeyF", { ...shift, altKey: true }))).toBe("alt+shift+f");
  expect(keyOf(press("ƒ", "KeyF", { altKey: true }))).toBeUndefined();
  expect(keyOf(press("k", "KeyK", { metaKey: true }), true)).toBe("mod+k");
  expect(keyOf(press("k", "KeyK", { ctrlKey: true }), false)).toBe("mod+k");
  expect(keyOf(press("k", "KeyK", { ctrlKey: true }), true)).toBeUndefined();
});

it("moves up and down a grid with rows of different lengths", () => {
  const box = (left: number, top: number) => ({ left, top, width: 100, height: 50 });
  // Two in the first row, three in the second, one in the third.
  const boxes = [box(0, 0), box(110, 0), box(0, 60), box(110, 60), box(220, 60), box(0, 120)];
  expect(besides(boxes, 1, "down")).toBe(3);
  expect(besides(boxes, 4, "up")).toBe(1);
  expect(besides(boxes, 4, "down")).toBe(5);
  expect(besides(boxes, 0, "up")).toBe(-1);
  expect(besides(boxes, 9, "up")).toBe(-1);
});

it("goes on in the list someone came from", () => {
  const all = ["a", "b", "c", "d"];
  expect(neighboursOf("c", all, ["a", "c"])).toEqual({
    position: 2,
    count: 2,
    previous: "a",
    next: undefined,
  });
  expect(neighboursOf("b", all, ["a", "c"])).toMatchObject({ position: 2, count: 4, next: "c" });
  expect(neighboursOf("gone", all, [])).toBeUndefined();
});
