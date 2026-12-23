import type { ReactNode } from "react";

export interface Segment<T extends string> {
  readonly id: T;
  readonly title: ReactNode;
  readonly disabled?: boolean;
  /** What to know about it, for whoever points at it. */
  readonly hint?: string | undefined;
}

interface SegmentsProps<T extends string> {
  readonly label: string;
  readonly segments: readonly Segment<T>[];
  readonly chosen: T | undefined;
  readonly onPick: (id: T) => void;
  /** Shown above it, or before it when `inline`. */
  readonly heading?: ReactNode;
  readonly inline?: boolean;
}

/** Picks one of a few. */
export function Segments<T extends string>({
  label,
  segments,
  chosen,
  onPick,
  heading,
  inline = false,
}: SegmentsProps<T>) {
  return (
    <fieldset
      aria-label={label}
      className={inline ? "flex items-center gap-2" : "flex flex-col gap-1.5"}
    >
      {heading && <span className="flex items-center gap-2 text-quiet text-sm">{heading}</span>}
      <span className="flex flex-wrap rounded-[10px] bg-well p-[3px] ring-1 ring-line ring-inset">
        {segments.map(({ id, title, disabled = false, hint }) => (
          // Buttons, not radios: those would take the arrow keys, which move between screens.
          <button
            key={id}
            type="button"
            aria-pressed={id === chosen}
            disabled={disabled}
            title={hint}
            className="flex min-h-7.5 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 text-[13px] text-quiet hover:enabled:text-ink focus-visible:-outline-offset-2 disabled:opacity-45 aria-pressed:bg-raised aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm"
            onClick={() => onPick(id)}
          >
            {title}
          </button>
        ))}
      </span>
    </fieldset>
  );
}
