import { isMac } from "../shortcuts.ts";

const names: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  " ": "Space",
  shift: "⇧",
  alt: isMac ? "⌥" : "Alt",
  mod: isMac ? "⌘" : "Ctrl",
};

/** The key that does the same as what it is next to. Only where there is a keyboard. */
export function Key({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="key">
      {name
        .split("+")
        .map((part) => names[part] ?? (part.length === 1 ? part.toUpperCase() : part))
        .join(" ")}
    </span>
  );
}
