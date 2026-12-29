import { countChanges, type FlowDifference, type Index, type Pull } from "@goldenflows/core";
import { useLoaderData, useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Chip } from "../components/chips.tsx";
import { ActiveFilters, focusFilters, WithFilters } from "../components/filter_panel.tsx";
import { ArrowIcon, BackIcon, DownIcon, NextIcon } from "../components/icons.tsx";
import { Key } from "../components/key.tsx";
import { Outside, ReviewLink } from "../components/outside.tsx";
import { ReportSummary } from "../components/report.tsx";
import { Segments } from "../components/segments.tsx";
import { Catalog, type Filters, filtersFrom, noFilters, queryOf, withoutLast } from "../filters.ts";
import { focusedItem, focusItem, moveFocus } from "../focus.ts";
import { dateOf, plural } from "../format.ts";
import { useIndex, usePull, useReport } from "../line.ts";
import { sectionsOf, withoutRepeats } from "../report.ts";
import { useSeen } from "../seen.ts";
import { useShortcuts } from "../shortcuts.ts";
import { useWords } from "../use_words.ts";
import { endPeek, rememberList, startPeek, takeOpened } from "../visited.ts";
import { addressOf, ChangeCard } from "./change_card.tsx";
import { type ChangesData, type ChangesQuery, rangeQuery } from "./changes_data.ts";

type Status = FlowDifference["status"];
type Show = Status | "all" | "unexpected";

/** Every flow a pull request changes, or that differs between two versions. */
export function ChangesPage() {
  const data = useLoaderData({ from: "/{-$line}/changes" });
  return data && <Changes data={data} />;
}

function Changes({ data }: { data: ChangesData }) {
  const { from, to, differences } = data;
  const index = useIndex();
  const pull = usePull();
  const query = useSearch({ from: "/{-$line}/changes" });
  // A flow that was removed is one of the changes, so it is never left out here.
  const filters = useMemo(() => ({ ...filtersFrom(query), removed: true }), [query]);
  const show: Show = query.show ?? "all";
  const words = useWords(index, filters.q !== "");
  const catalog = useMemo(
    () =>
      new Catalog(
        // In here "removed" is a status of its own, with a tab.
        differences.map(({ flow }) => flow),
        words.found,
      ),
    [differences, words.found],
  );
  const wanted = useDeferredValue(filters);
  const matching = useMemo(() => {
    const ids = new Set(catalog.find(wanted).map(({ id }) => id));
    return differences.filter(({ flow }) => ids.has(flow.id));
  }, [catalog, wanted, differences]);
  const report = useReport();
  const judged = useMemo(() => new Map(report?.flows.map((flow) => [flow.id, flow])), [report]);
  const isUnexpected = (one: FlowDifference): boolean =>
    judged.get(one.flow.id)?.judgement === "unexpected";
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { sections, shown } = useMemo(() => {
    const picked = matching.filter(
      ({ flow, status }) =>
        show === "all" ||
        show === status ||
        (show === "unexpected" && judged.get(flow.id)?.judgement === "unexpected"),
    );
    const sections = sectionsOf(picked, report).map((section) => ({
      ...section,
      count: section.differences.length,
      ...withoutRepeats(section.differences, report, opened),
    }));
    return { sections, shown: sections.flatMap((section) => section.shown) };
  }, [matching, show, report, judged, opened]);
  const seen = useSeen();
  const open = useCallback(
    (id: string): void =>
      setOpened((before) => {
        const after = new Set(before);
        if (!after.delete(id)) after.add(id);
        return after;
      }),
    [],
  );

  const navigate = useNavigate();
  const go = (next: ChangesQuery): void =>
    void navigate({ to: "/{-$line}/changes", search: next, replace: true, resetScroll: false });
  const range = rangeQuery(index, from, to);
  const asked = (picks: Filters): ChangesQuery => ({
    ...range,
    ...queryOf({ ...picks, removed: false }),
    ...(show !== "all" && { show }),
  });
  const pick = (next: Show): void => {
    const { show: _, ...rest } = asked(filters);
    go(next === "all" ? rest : { ...rest, show: next });
  };
  const move = (older: number, newer: number): void => {
    const { from: _, to: __, ...rest } = asked(filters);
    go({ ...rest, ...rangeQuery(index, older, newer) });
  };
  const newest = index.versions.length - 1;
  const older = pull === undefined && to > 1 ? () => move(to - 2, to - 1) : undefined;
  const newer = pull === undefined && to < newest ? () => move(to, to + 1) : undefined;

  useEffect(() => {
    rememberList({
      line: index.line,
      page: "changes",
      flows: shown.map(({ flow, variants }) => ({ id: flow.id, variants: Object.keys(variants) })),
      query: Object.fromEntries(
        Object.entries(query).filter((entry): entry is [string, string | string[]] => !!entry[1]),
      ),
    });
  }, [index.line, shown, query]);
  useEffect(() => {
    endPeek();
    const opened = takeOpened();
    if (opened !== undefined && document.activeElement === document.body) focusItem(opened);
  }, []);

  const peek = (): boolean => {
    const found = shown.find(({ flow }) => flow.id === focusedItem());
    if (found === undefined) return false;
    startPeek();
    const { params, search } = addressOf(index, found, data);
    void navigate({
      to: "/{-$line}/flow/$feature/$name",
      params,
      search: { ...search, step: "1" },
    });
    return true;
  };
  useShortcuts("What changed", [
    { keys: ["j", "ArrowRight"], does: "Next flow", run: () => moveFocus("next") },
    { keys: ["k", "ArrowLeft"], does: "Previous flow", run: () => moveFocus("previous") },
    { keys: ["ArrowDown"], does: "The flow below", run: () => moveFocus("down") },
    { keys: ["ArrowUp"], does: "The flow above", run: () => moveFocus("up") },
    { keys: ["Enter"], does: "Compare it" },
    { keys: [" "], does: "Walk through it, and Esc comes back here", run: peek },
    { keys: ["1"], does: "Show everything that changed", run: () => pick("all") },
    { keys: ["2"], does: "Only changed flows", run: () => pick("changed") },
    { keys: ["3"], does: "Only new flows", run: () => pick("new") },
    { keys: ["4"], does: "Only removed flows", run: () => pick("removed") },
    ...(report?.scope
      ? [{ keys: ["5"], does: "Only what wasn’t expected", run: () => pick("unexpected") }]
      : []),
    ...(pull === undefined
      ? []
      : [
          {
            keys: ["e"],
            does: "Mark it as seen, or not",
            run: () => {
              const id = focusedItem();
              if (id !== undefined) seen.toggle(id);
            },
          },
        ]),
    ...(pull === undefined && newest > 1
      ? [
          { keys: ["["], does: "The change before", run: () => older?.() },
          { keys: ["]"], does: "The change after", run: () => newer?.() },
        ]
      : []),
    { keys: ["f"], does: "Filter", run: focusFilters },
    {
      keys: ["shift+f"],
      does: "Remove the last filter",
      run: () => go(asked(withoutLast(filters))),
    },
    { keys: ["alt+shift+f"], does: "Remove all filters", run: () => go(asked(noFilters)) },
  ]);

  const counts = countChanges(matching);
  const present = index.flows.filter((flow) => !flow.removed).length;
  // Among the flows of today, so it says nothing about a range that ended earlier.
  const same =
    to === newest ? present - differences.filter(({ status }) => status !== "removed").length : 0;
  const tab = (id: Show, title: string, count: number, key: string) => ({
    id,
    title: (
      <>
        {title} <span className="text-quiet tabular-nums">{count}</span> <Key name={key} />
      </>
    ),
  });
  return (
    <WithFilters
      catalog={catalog}
      filters={filters}
      onChange={(picks) => go(asked(picks))}
      hidden={differences.length === 0}
    >
      <title>{`${pull ? `#${pull.number} ${pull.title}` : "What changed"} · ${index.project.title}`}</title>
      {pull ? (
        <>
          <PullHeader pull={pull} index={index} />
          {report && <ReportSummary report={report} />}
        </>
      ) : (
        <RangeHeader index={index} from={from} to={to} onMove={move} older={older} newer={newer} />
      )}
      {differences.length > 0 && (
        <div className="mt-4 mb-4 flex flex-wrap items-center gap-3">
          <Segments
            label="Show"
            chosen={show}
            onPick={pick}
            segments={[
              tab("all", "All changes", matching.length, "1"),
              tab("changed", "Changed", counts.changed, "2"),
              tab("new", "New", counts.new, "3"),
              tab("removed", "Removed", counts.removed, "4"),
              ...(report?.scope
                ? [tab("unexpected", "Not expected", matching.filter(isUnexpected).length, "5")]
                : []),
            ]}
          />
          {pull && (
            <p className="text-quiet text-sm tabular-nums">
              {matching.filter(({ flow }) => seen.has(flow.id)).length} of {matching.length} seen
            </p>
          )}
        </div>
      )}
      <ActiveFilters filters={filters} onChange={(picks) => go(asked(picks))} />
      {same > 0 && differences.length > 0 && (
        <p className="mb-4 text-quiet text-sm">{plural(same, "flow")} without a difference.</p>
      )}
      <p role="status" className="sr-only">
        {plural(shown.length, "flow")}
      </p>
      {sections.map(({ id, title, count, shown, standsFor }) => (
        <section key={id} aria-labelledby={`section-${id}`} className="mb-8">
          <h2 id={`section-${id}`} className="mt-2 mb-3 font-semibold text-xl">
            {title} <span className="font-normal text-base text-quiet">{count}</span>
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,34rem),1fr))] gap-x-3">
            {shown.map((difference) => (
              <ChangeCard
                key={difference.flow.id}
                difference={difference}
                index={index}
                data={data}
                judged={judged.get(difference.flow.id)}
                seen={pull && seen.has(difference.flow.id)}
                onSeen={seen.toggle}
                standsFor={standsFor.get(difference.flow.id) ?? 0}
                opened={opened.has(difference.flow.id)}
                onOpen={open}
              />
            ))}
          </ul>
        </section>
      ))}
      {shown.length === 0 && (
        <Nothing filtered={differences.length > 0}>
          {pull
            ? "No screen, action or text is different with it."
            : "Pick versions further apart."}
        </Nothing>
      )}
    </WithFilters>
  );
}

function Nothing({ filtered, children }: { filtered: boolean; children: ReactNode }) {
  return (
    <div className="mt-6 rounded-xl bg-sheet p-10 text-center">
      <p className="font-medium text-lg">{filtered ? "Nothing here" : "No flow is different"}</p>
      <p className="mt-1 text-quiet">
        {filtered ? "No change matches what is picked above and in the filters." : children}
      </p>
    </div>
  );
}

function PullHeader({ pull, index }: { pull: Pull; index: Index }) {
  const base = index.versions[0];
  return (
    <header>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="font-semibold text-2xl tracking-tight">{pull.title}</h1>
        <Chip look={pull.state === "open" ? "good" : "plain"}>{states[pull.state]}</Chip>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-quiet">
        <p>
          <span className="text-ink">#{pull.number}</span>
          {pull.author && ` by ${pull.author}`}, {dateOf(pull.updated)}. Compared with the app
          {base ? ` as it was at ${base.label}, ${dateOf(base.date)}` : " before it"}.
        </p>
        {pull.url && <ReviewLink url={pull.url} />}
      </div>
    </header>
  );
}

const states = { open: "Open", merged: "Merged", closed: "Closed" } as const;

interface RangeProps {
  readonly index: Index;
  readonly from: number;
  readonly to: number;
  readonly onMove: (from: number, to: number) => void;
  readonly older: (() => void) | undefined;
  readonly newer: (() => void) | undefined;
}

/** Picks what to compare on the main line. */
function RangeHeader({ index, from, to, onMove, older, newer }: RangeProps) {
  const newest = index.versions.length - 1;
  const live = index.versions.findLastIndex((version) => version.live);
  const released =
    live >= 0
      ? live
      : index.versions.findLastIndex((version) => (version.releases ?? []).length > 0);
  const picks = [
    { id: "latest", title: "Latest change", from: newest - 1 },
    ...(released >= 0 && released < newest
      ? [
          {
            id: "release",
            title: `Since ${index.versions[released]?.label}`,
            from: released,
          },
        ]
      : []),
    { id: "all", title: "Since the start", from: 0 },
  ];
  const between = index.versions.slice(from + 1, to + 1).reverse();
  return (
    <header>
      <h1 className="font-semibold text-2xl tracking-tight">What changed</h1>
      {newest > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Segments
            label="Quick picks"
            chosen={to === newest ? picks.find((pick) => pick.from === from)?.id : undefined}
            segments={picks}
            onPick={(id) => {
              const pick = picks.find((one) => one.id === id);
              if (pick !== undefined) onMove(pick.from, newest);
            }}
          />
          <VersionSelect
            label="From"
            index={index}
            value={from}
            allowed={(at) => at < newest}
            onPick={(at) => onMove(at, at < to ? to : newest)}
          />
          <ArrowIcon />
          <VersionSelect
            label="To"
            index={index}
            value={to}
            allowed={(at) => at > 0}
            onPick={(at) => onMove(from < at ? from : at - 1, at)}
          />
          <span className="flex gap-1">
            <Step label="The change before" onStep={older}>
              <BackIcon /> <Key name="[" />
            </Step>
            <Step label="The change after" onStep={newer}>
              <Key name="]" /> <NextIcon />
            </Step>
          </span>
        </div>
      )}
      {to - from === 1 && between[0] && (
        <p className="mt-3 text-quiet">
          <VersionLine version={between[0]} />
        </p>
      )}
      {to - from > 1 && (
        <details className="mt-3 text-quiet">
          <summary className="w-fit cursor-pointer rounded">
            {plural(between.length, "version")} in between
          </summary>
          <ul className="mt-2 space-y-1 pl-4">
            {between.map((version) => (
              <li key={version.build}>
                <VersionLine version={version} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </header>
  );
}

function VersionLine({ version }: { version: Index["versions"][number] }) {
  const { label, summary, url, author, date } = version;
  const text = summary ? `${label} ${summary}` : label;
  return (
    <>
      {url ? <Outside href={url}>{text}</Outside> : <span className="text-ink">{text}</span>}
      {author && ` by ${author}`}, {dateOf(date)}
    </>
  );
}

function Step({
  label,
  onStep,
  children,
}: {
  label: string;
  onStep: (() => void) | undefined;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="control px-2.5"
      aria-label={label}
      title={label}
      aria-disabled={onStep === undefined}
      onClick={onStep}
    >
      {children}
    </button>
  );
}

function VersionSelect({
  label,
  index,
  value,
  allowed,
  onPick,
}: {
  label: string;
  index: Index;
  value: number;
  allowed: (version: number) => boolean;
  onPick: (version: number) => void;
}) {
  return (
    <span className="relative w-52">
      <select
        className="control control-select"
        aria-label={label}
        value={value}
        onChange={(event) => onPick(Number(event.target.value))}
      >
        {index.versions
          .map((version, at) => (
            <option key={version.build} value={at} disabled={!allowed(at)}>
              {`${version.label} · ${dateOf(version.date)}${version.summary ? ` · ${version.summary}` : ""}`}
            </option>
          ))
          .reverse()}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-quiet">
        <DownIcon />
      </span>
    </span>
  );
}
