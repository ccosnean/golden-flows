import { useEffect, useRef } from "react";
import { readRemembered, writeRemembered } from "./remembered.ts";

export interface Shortcut {
  /**
   * As `KeyboardEvent.key` names them, letters in lowercase, with `shift+`, `alt+shift+` or `mod+`
   * (⌘ on a Mac, Ctrl elsewhere) before them. Any of them does it.
   */
  readonly keys: readonly string[];
  readonly does: string;
  /** Left out for what the browser does by itself. `false` leaves the key to the browser. */
  readonly run?: () => unknown;
}

export interface ShortcutGroup {
  readonly title: string;
  readonly shortcuts: readonly Shortcut[];
}

interface Options {
  /** While it is there, only its own shortcuts work, and those that are `always` there. */
  readonly modal?: boolean;
  readonly always?: boolean;
}

interface Entry extends Options {
  readonly latest: { current: ShortcutGroup };
}

const entries = new Set<Entry>();

/** Makes shortcuts work, and lists them in the help, for as long as a component is there. */
export function useShortcuts(
  title: string,
  shortcuts: readonly Shortcut[],
  { modal = false, always = false }: Options = {},
): void {
  const latest = useRef<ShortcutGroup>({ title, shortcuts });
  useEffect(() => {
    latest.current = { title, shortcuts };
  });
  useEffect(() => {
    const entry = { latest, modal, always };
    entries.add(entry);
    return () => {
      entries.delete(entry);
    };
  }, [modal, always]);
}

/** What works right now, the most specific first. */
export function activeGroups(): ShortcutGroup[] {
  // What came last belongs to the page, what was there before to every page.
  const all = [...entries].reverse();
  const modal = all.find((entry) => entry.modal);
  const active = modal ? [modal, ...all.filter((entry) => entry.always)] : all;
  return active
    .toSorted((a, b) => Number(a.always ?? false) - Number(b.always ?? false))
    .map((entry) => entry.latest.current);
}

let lettersOn = readRemembered("shortcuts", "boolean", true);
showHints();

/** Letters can be switched off: speech input and shaking hands press them by accident. */
export const lettersWork = (): boolean => lettersOn;

export function setLettersWork(on: boolean): void {
  lettersOn = on;
  writeRemembered("shortcuts", on);
  showHints();
}

function showHints(): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset["shortcuts"] = lettersOn ? "on" : "off";
  }
}

type KeyPress = Pick<KeyboardEvent, "key" | "code" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

export const isMac: boolean =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** What is pressed, as shortcuts name it. Undefined for what belongs to the browser or the system. */
export function keyOf(event: KeyPress, mac: boolean = isMac): string | undefined {
  const { key, code, shiftKey, altKey } = event;
  const mod = mac ? event.metaKey : event.ctrlKey;
  if (mac ? event.ctrlKey : event.metaKey) return undefined;
  const inPlace = /^(?:Key|Digit)(.)$/.exec(code)?.[1]?.toLowerCase();
  // With Alt a Mac types another letter, so there the place counts.
  if (altKey) return !mod && shiftKey && inPlace ? `alt+shift+${inPlace}` : undefined;
  const name = nameOf(key, code, inPlace);
  if (mod) return shiftKey ? undefined : `mod+${name}`;
  return shiftKey && (/^[a-z]$/.test(name) || name === " ") ? `shift+${name}` : name;
}

const brackets: Record<string, string> = { BracketLeft: "[", BracketRight: "]" };

/** The letter on the key. Without Latin letters on the keyboard, the one in the same place. */
function nameOf(key: string, code: string, inPlace: string | undefined): string {
  if (/^[a-z0-9/?]$/i.test(key)) return key.toLowerCase();
  // Chosen for being next to each other, so other layouts use the same two keys.
  const bracket = brackets[code];
  if (bracket !== undefined) return bracket;
  return key.length > 1 || /^[\x20-\x7e]$/.test(key) ? key : (inPlace ?? key);
}

const TYPING =
  "input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable]:not([contenteditable=false])";

/**
 * Whether the element with the focus can't do without this key. Only then does it keep it: anything
 * else has to work the same wherever the focus happens to be.
 */
function needsItself(element: Element, key: string): boolean {
  if (element.closest(TYPING) !== null) return true;
  switch (key) {
    case "ArrowLeft":
    case "ArrowRight":
    case "Home":
    case "End":
      return element.closest("[role=separator], input[type=range]") !== null;
    case "ArrowUp":
    case "ArrowDown":
      return element.closest("select, input[type=radio], input[type=range]") !== null;
    case " ":
      return element.closest("select, button, input, summary") !== null;
    case "Enter":
      return element.closest("select, button, input, summary, a") !== null;
    default:
      return false;
  }
}

export function onShortcutKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing) return;
  const key = keyOf(event);
  if (key === undefined) return;
  if (!key.startsWith("mod+")) {
    if (/^(alt\+)?(shift\+)?[^ ]$/.test(key) && !lettersOn) return;
    if (event.target instanceof Element && needsItself(event.target, key)) return;
  }
  const run = runOf(key);
  if (run === undefined) return;
  if (key === "Escape") waiting.length = 0;
  else if (waiting.length > 0 || changing()) {
    event.preventDefault();
    waiting.push(key);
    if (waiting.length === 1) setTimeout(runNext);
    return;
  }
  if (run() !== false) event.preventDefault();
}

const runOf = (key: string): Shortcut["run"] =>
  activeGroups()
    .flatMap(({ shortcuts }) => shortcuts)
    .find((shortcut) => shortcut.run && shortcut.keys.includes(key))?.run;

let changing = (): boolean => false;
const waiting: string[] = [];

/**
 * Keys pressed while another page is loading wait for it: `1` twice goes two variants on, however
 * fast. The page that is still shown would take the second from where the first started.
 */
export function waitWhile(changes: () => boolean): void {
  changing = changes;
}

function runNext(): void {
  if (!changing()) {
    const key = waiting.shift();
    if (key !== undefined) runOf(key)?.();
  }
  if (waiting.length > 0) setTimeout(runNext, 10);
}

let byPointer = false;

/**
 * A control that was clicked gives the focus back, as it does in Safari: otherwise the next Space
 * would press it again. Someone who came to it with the keyboard stays there.
 */
export function releaseAfterClick(event: Event): void {
  if (event.type === "pointerdown" || event.type === "keydown") {
    byPointer = event.type === "pointerdown";
    return;
  }
  if (!byPointer) return;
  // The browser moves the focus to the input of a label only after the click.
  setTimeout(() => {
    const focused = document.activeElement;
    const opened = event.type === "click" && focused instanceof HTMLSelectElement;
    if (
      !opened &&
      focused?.matches(
        "button, summary, select, input:is([type=checkbox], [type=radio], [type=range])",
      )
    ) {
      (focused as HTMLElement).blur();
    }
  });
}
