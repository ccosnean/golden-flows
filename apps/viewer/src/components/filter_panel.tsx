import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { type Catalog, type Facet, type Filters, labelOf, pickCount, toggle } from "../filters.ts";
import { useRemembered } from "../remembered.ts";
import { CloseIcon, FilterIcon } from "./icons.tsx";

interface FilterProps {
  readonly catalog: Catalog;
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
}

const titles: Record<Facet, string> = {
  kind: "Journey",
  issue: "Known issues",
  feature: "Feature",
  condition: "Based on",
  flag: "Feature flags",
  tag: "Tags",
};

const inputs = (): HTMLInputElement[] => [
  ...document.querySelectorAll<HTMLInputElement>("#filters details[open] input:not(:disabled)"),
];

/** False on a phone, where they are behind a button. */
export function focusFilters(): boolean {
  const first = inputs().find((input) => input.checkVisibility());
  first?.focus();
  return first !== undefined;
}

/** Up and down go through the filters, and Escape leaves them. */
function onFilterKey(event: KeyboardEvent<HTMLElement>): void {
  const { target } = event;
  if (!(target instanceof HTMLInputElement) || target.type !== "checkbox") return;
  if (event.key === "Escape") target.blur();
  else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const all = inputs();
    all[all.indexOf(target) + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  } else return;
  event.preventDefault();
}

const WIDTH = { least: 200, normal: 256, most: 480 } as const;

/** The filters beside the results, or behind a button on a phone. */
export function WithFilters({
  children,
  hidden = false,
  ...props
}: FilterProps & { children: ReactNode /** There is nothing to filter. */; hidden?: boolean }) {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useRemembered("filters-width", "number", WIDTH.normal);
  const panel = "filters";
  const count = pickCount(props.filters);
  if (hidden) return <div className="px-4 py-4 sm:px-6">{children}</div>;
  return (
    <div className="lg:flex">
      <button
        type="button"
        className="control m-4 mb-0 sm:mx-6 lg:hidden"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
      >
        <FilterIcon /> Filters{count > 0 && ` · ${count}`}
      </button>
      <aside
        id={panel}
        aria-label="Filters"
        onKeyDown={onFilterKey}
        className={`${open ? "block" : "hidden"} relative shrink-0 lg:sticky lg:top-14 lg:block lg:h-[calc(100dvh-3.5rem)] lg:w-(--filters-width)`}
        style={{ "--filters-width": `${width}px` } as React.CSSProperties}
      >
        <div className="h-full overflow-y-auto px-4 pt-4 pb-8 sm:px-6 lg:pr-3">
          <Panel {...props} />
        </div>
        <Grip width={width} onChange={setWidth} />
      </aside>
      <div className="min-w-0 flex-1 px-4 py-4 sm:px-6">{children}</div>
    </div>
  );
}

function Panel({ catalog, filters, onChange }: FilterProps) {
  return (
    <>
      <div className="flex h-8 items-center justify-between">
        <h2 className="font-semibold">Filters</h2>
        {(pickCount(filters) > 0 || filters.q !== "") && (
          <button
            type="button"
            className="rounded text-quiet text-sm underline underline-offset-2 hover:text-ink"
            onClick={() => onChange({ ...filters, q: "", ...noPicks, tagmode: "any" })}
          >
            Clear all
          </button>
        )}
      </div>
      {(Object.keys(titles) as Facet[]).map((facet) => (
        <Section key={facet} facet={facet} {...{ catalog, filters, onChange }} />
      ))}
    </>
  );
}

const noPicks: Record<Facet, readonly string[]> = {
  kind: [],
  issue: [],
  feature: [],
  condition: [],
  flag: [],
  tag: [],
};

function Section({ facet, catalog, filters, onChange }: FilterProps & { facet: Facet }) {
  const [open, setOpen] = useRemembered(`section-${facet}`, "boolean", true);
  const options = catalog.options(filters, facet);
  if (options.length === 0) return null;
  const picked = filters[facet];
  return (
    <details
      open={open}
      className="mt-4"
      onToggle={(event) => {
        if (event.currentTarget.open !== open) setOpen(event.currentTarget.open);
      }}
    >
      <summary className="rounded font-medium text-quiet text-sm">
        {titles[facet]}
        {picked.length > 0 && <span className="text-ink"> · {picked.length}</span>}
      </summary>
      {facet === "tag" && picked.length > 1 && (
        <fieldset className="mt-2 flex gap-4 text-sm">
          <legend className="sr-only">Match tags</legend>
          {(["any", "all"] as const).map((mode) => (
            <label key={mode} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="tagmode"
                className="accent-ink"
                checked={filters.tagmode === mode}
                onChange={() => onChange({ ...filters, tagmode: mode })}
              />
              {mode === "any" ? "Any of them" : "All of them"}
            </label>
          ))}
        </fieldset>
      )}
      <ul className="mt-1">
        {options.map(({ value, count }) => {
          const on = picked.includes(value);
          return (
            <li key={value}>
              <label
                className={`flex items-baseline gap-2 rounded px-1 py-1 text-sm ${count === 0 && !on ? "text-quiet opacity-60" : "hover:bg-sheet"}`}
              >
                <input
                  type="checkbox"
                  className="translate-y-0.5 accent-ink"
                  checked={on}
                  disabled={count === 0 && !on}
                  onChange={() => onChange(toggle(filters, facet, value))}
                />
                <span className="min-w-0 flex-1 break-words">{labelOf(facet, value)}</span>
                <span className="text-quiet text-xs tabular-nums">{count}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** What is picked, each removable with one click. */
export function ActiveFilters({ filters, onChange }: Omit<FilterProps, "catalog">) {
  const picks = (Object.keys(titles) as Facet[]).flatMap((facet) =>
    filters[facet].map((value) => ({ facet, value })),
  );
  if (picks.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="mb-3 flex flex-wrap gap-2">
      {picks.map(({ facet, value }) => (
        <li key={`${facet} ${value}`}>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2.5 py-1 text-sheet text-sm"
            aria-label={`Remove the filter ${labelOf(facet, value)}`}
            onClick={() => onChange(toggle(filters, facet, value))}
          >
            {labelOf(facet, value)} <CloseIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Makes the filters wider: drag it, use the arrow keys, or double-click to reset. */
function Grip({ width, onChange }: { width: number; onChange: (width: number) => void }) {
  const start = useRef<{ x: number; width: number }>(undefined);
  const set = (next: number): void =>
    onChange(Math.round(Math.min(WIDTH.most, Math.max(WIDTH.least, next))));
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = event.shiftKey ? 48 : 16;
    const next = {
      ArrowLeft: width - step,
      ArrowRight: width + step,
      Home: WIDTH.least,
      End: WIDTH.most,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    set(next);
  };
  const onPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, width };
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> can't be focused and dragged
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the filters"
      aria-valuemin={WIDTH.least}
      aria-valuemax={WIDTH.most}
      aria-valuenow={width}
      tabIndex={0}
      className="absolute inset-y-0 right-0 hidden w-1.5 cursor-col-resize touch-none border-line border-r hover:border-edge lg:block"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={(event) => {
        if (start.current) set(start.current.width + event.clientX - start.current.x);
      }}
      onPointerUp={() => {
        start.current = undefined;
      }}
      onPointerCancel={() => {
        start.current = undefined;
      }}
      onDoubleClick={() => set(WIDTH.normal)}
    />
  );
}
