import type { Index, StepChange } from "@golden-flows/core";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Chip } from "../components/chips.tsx";
import { ArrowIcon } from "../components/icons.tsx";
import { ChangedScreen, Screen } from "../components/screen.tsx";
import { type Difference, type Pair, paintDifference, useDifference } from "../difference.ts";
import { human, plural, sentence } from "../format.ts";
import { useNear } from "../use_near.ts";
import { stepStatuses } from "./change_text.ts";
import type { CompareView, FlowPageData } from "./flow_data.ts";

export const viewTitles: Record<CompareView, string> = {
  side: "Side by side",
  slider: "Slider",
  highlight: "Highlight",
};

interface ComparisonProps {
  readonly index: Index;
  readonly data: FlowPageData;
  readonly view: CompareView;
  /** Also the screens that didn't change. */
  readonly same: boolean;
  /** How wide a screen is shown. */
  readonly width: number;
  readonly onShowSame: () => void;
}

/** What is different, screen by screen. */
export function Comparison({ index, data, view, same, width, onShowSame }: ComparisonProps) {
  const { change, before = 0, version, flow } = data;
  if (change === undefined) return null;
  const shown = change.steps.filter((step) => same || step.status !== "same");
  const hidden = change.steps.length - shown.length;
  const label = (at: number): string => index.versions[at]?.label ?? "";
  return (
    <div style={{ "--screen": `${width}px` } as React.CSSProperties}>
      <Fields data={data} />
      <ol className="flex flex-wrap gap-x-12 gap-y-10">
        {shown.map((step) => (
          <Row
            key={`${step.status === "removed" ? "removed " : ""}${step.number}`}
            step={step}
            view={view}
            variant={index.variants[data.variant]}
            labels={{ before: label(before), after: label(version) }}
          />
        ))}
      </ol>
      {hidden > 0 && (
        <button
          type="button"
          className="mt-8 rounded text-quiet underline underline-offset-2 hover:text-ink"
          onClick={onShowSame}
        >
          Show {plural(hidden, "screen")} that didn’t change
        </button>
      )}
      {flow.outcome && !change.fields.includes("outcome") && (
        <p className="mt-8 text-quiet">How it ends: {flow.outcome}</p>
      )}
    </div>
  );
}

const fieldTitles = { title: "Title", entry: "Starts at", outcome: "How it ends" } as const;

/** What changed around the screens. */
function Fields({ data: { change, flow, old } }: { data: FlowPageData }) {
  if (change === undefined || change.fields.length === 0) return null;
  return (
    <dl className="mb-8 max-w-prose space-y-2 rounded-xl bg-sheet px-5 py-4">
      {change.fields.map((field) => (
        <div key={field}>
          <dt className="text-quiet text-sm">{fieldTitles[field]}</dt>
          <dd>
            <OldAndNew before={old?.[field]} after={flow[field]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function OldAndNew({ before, after }: { before: string | undefined; after: string | undefined }) {
  return (
    <>
      {before && (
        <del className="mr-2 text-quiet">
          <span className="sr-only">Before: </span>
          {before}
        </del>
      )}
      {after ? (
        <ins className="no-underline">
          <span className="sr-only">After: </span>
          {after}
        </ins>
      ) : (
        <span className="text-quiet">Nothing now</span>
      )}
    </>
  );
}

interface RowProps {
  readonly step: StepChange;
  readonly view: CompareView;
  readonly variant: Index["variants"][string] | undefined;
  readonly labels: { readonly before: string; readonly after: string };
}

function Row({ step, view, variant, labels }: RowProps) {
  const { before, after, status, number } = step;
  const [near, isNear] = useNear<HTMLLIElement>();
  const pair = { before: before?.image ?? "", after: after?.image ?? "" };
  const difference = useDifference(pair, isNear && status === "screen");
  const name = (after ?? before)?.name ?? "";
  const wide = status === "screen" && view === "side";
  const alt = (when: string): string => `${human(name)}, ${when}`;
  const pictures = ((): ReactNode => {
    if (before === undefined || after === undefined) {
      const [image, when] = after
        ? [after.image, `After, ${labels.after}`]
        : [before?.image ?? "", `Before, ${labels.before}`];
      return (
        <Figure caption={when}>
          <Screen image={image} alt={alt(when)} variant={variant} />
        </Figure>
      );
    }
    if (status !== "screen") {
      return (
        <Figure caption="Before and after">
          <Screen image={after.image} alt={alt("in both")} variant={variant} />
        </Figure>
      );
    }
    if (view === "slider") return <Slider pair={pair} variant={variant} name={human(name)} />;
    if (view === "highlight") {
      return (
        <Figure caption="What changed, in pink">
          <Highlight pair={pair} variant={variant} alt={alt("what changed")} wanted={isNear} />
        </Figure>
      );
    }
    return (
      <>
        <Figure caption={`Before, ${labels.before}`}>
          <Screen image={before.image} alt={alt("before")} variant={variant} />
        </Figure>
        <Figure caption={`After, ${labels.after}`}>
          <ChangedScreen
            image={after.image}
            before={before.image}
            alt={alt("after")}
            variant={variant}
          />
        </Figure>
      </>
    );
  })();
  return (
    <li
      ref={near}
      tabIndex={-1}
      data-item={after ? number : `removed-${number}`}
      // Every line above a picture has one height, so pictures next to each other start together.
      style={{ width: wide ? "calc(var(--screen) * 2 + 1rem)" : "var(--screen)" }}
      className="max-w-full scroll-mt-20 scroll-mb-6 rounded-lg outline-offset-8"
    >
      <h2 className="flex h-7 items-center gap-2 whitespace-nowrap">
        <span className="text-quiet tabular-nums">{number}</span>
        <span className="truncate font-medium" title={sentence(name)}>
          {sentence(name)}
        </span>
        {status !== "same" && <Chip look={looks[status]}>{stepStatuses[status]}</Chip>}
      </h2>
      <p className="truncate text-quiet text-sm">
        {status === "screen" ? extentOf(difference) : extents[status]}
      </p>
      <div className="mt-2 flex gap-4">{pictures}</div>
      <div className="mt-3 space-y-2">
        {(after?.action ?? before?.action) && (
          <p className="flex items-start gap-2 font-medium">
            <span className="mt-1.5">
              <ArrowIcon />
            </span>
            <span>
              {before && after && before.action?.text !== after.action?.text ? (
                <OldAndNew before={before.action?.text} after={after.action?.text} />
              ) : (
                (after ?? before)?.action?.text
              )}
            </span>
          </p>
        )}
        {[
          [before?.note, after?.note] as const,
          [before?.problem?.text, after?.problem?.text] as const,
        ].map(
          ([old, now], at) =>
            (old || now) && (
              <p key={at === 0 ? "note" : "problem"} className="text-quiet text-sm">
                {at === 1 && "Known issue: "}
                {before && after && old !== now ? (
                  <OldAndNew before={old} after={now} />
                ) : (
                  (now ?? old)
                )}
              </p>
            ),
        )}
      </div>
    </li>
  );
}

const looks = {
  added: "good",
  removed: "fault",
  screen: "mark",
  action: "mark",
  notes: "plain",
} as const;

const extents = {
  added: "It wasn’t there before",
  removed: "It isn’t there any more",
  action: "The same picture",
  notes: "The same picture",
  same: "Nothing is different",
} as const;

function extentOf(difference: Difference | "failed" | undefined): string {
  if (difference === undefined) return "Comparing…";
  if (difference === "failed") return "The pictures could not be compared";
  const { share, areas } = difference;
  if (areas.length === 0) return "The pictures turn out to be the same";
  const percent = share * 100;
  const much = percent < 0.1 ? "Less than 0.1%" : `${percent.toFixed(percent < 10 ? 1 : 0)}%`;
  return `${much} of the screen, in ${plural(areas.length, "place")}`;
}

function Figure({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="w-(--screen) min-w-0">
      <figcaption className="mb-1.5 truncate text-quiet text-sm">{caption}</figcaption>
      {children}
    </figure>
  );
}

interface PairProps {
  readonly pair: Pair;
  readonly variant: Index["variants"][string] | undefined;
}

/** Both on top of each other, with a line to pull across. */
function Slider({ pair, variant, name }: PairProps & { name: string }) {
  const [at, setAt] = useState(50);
  return (
    <Figure caption="Before on the left, after on the right">
      <span className="relative block rounded-screen has-focus-visible:outline-2 has-focus-visible:outline-ink has-focus-visible:outline-offset-2">
        <Screen image={pair.after} alt={`${name}, after`} variant={variant} />
        <span className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}>
          <Screen image={pair.before} alt={`${name}, before`} variant={variant} />
        </span>
        <span
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-change"
          style={{ left: `${at}%` }}
        />
        <input
          type="range"
          min="0"
          max="100"
          value={at}
          aria-label={`${name}: how much of before to show`}
          className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          onChange={(event) => setAt(Number(event.target.value))}
        />
      </span>
    </Figure>
  );
}

/** The screen as it is now, faded, with every pixel that differs painted over it. */
function Highlight({ pair, variant, alt, wanted }: PairProps & { alt: string; wanted: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { before, after } = pair;
  useEffect(() => {
    if (!wanted || canvas.current === null) return;
    // When it fails, the line above says so.
    paintDifference({ before, after }, canvas.current).catch(() => undefined);
  }, [before, after, wanted]);
  return (
    <span className="relative block">
      <span className="block opacity-30">
        <Screen image={after} alt={alt} variant={variant} />
      </span>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full rounded-screen" />
    </span>
  );
}
