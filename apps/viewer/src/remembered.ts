import { useState } from "react";

/** Only these are kept: simple enough that what comes back can be checked. */
type Kept = { number: number; boolean: boolean; string: string };

/** What this browser kept under `key`, when it lets us. */
export function readRemembered<K extends keyof Kept>(
  key: string,
  kind: K,
  initial: Kept[K],
): Kept[K] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(`golden-flows:${key}`) ?? "null");
    return typeof saved === kind ? (saved as Kept[K]) : initial;
  } catch {
    return initial;
  }
}

export function writeRemembered(key: string, value: Kept[keyof Kept]): void {
  try {
    localStorage.setItem(`golden-flows:${key}`, JSON.stringify(value));
  } catch {
    // A private window: it lasts until the page is closed.
  }
}

/** State that this browser keeps. */
export function useRemembered<K extends keyof Kept>(
  key: string,
  kind: K,
  initial: Kept[K],
): [Kept[K], (value: Kept[K]) => void] {
  const [value, setValue] = useState<Kept[K]>(() => readRemembered(key, kind, initial));
  const set = (next: Kept[K]): void => {
    setValue(next);
    writeRemembered(key, next);
  };
  return [value, set];
}
