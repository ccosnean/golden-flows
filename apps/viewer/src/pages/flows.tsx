import type { FlowSummary, Index, Search } from "@goldenflows/core";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { memo, useDeferredValue, useEffect, useMemo } from "react";
import { FlowChips } from "../components/chips.tsx";
import { ActiveFilters, focusFilters, WithFilters } from "../components/filter_panel.tsx";
import { Marked } from "../components/marked.tsx";
import { Screen } from "../components/screen.tsx";
import {
  Catalog,
  type Filters,
  featureOf,
  filtersFrom,
  noFilters,
  queryOf,
  withoutLast,
} from "../filters.ts";
import { focusedItem, focusItem, moveFocus } from "../focus.ts";
import { plural, sentence } from "../format.ts";
import { useIndex } from "../line.ts";
import { lookIn } from "../look.ts";
import { statusIn } from "../pull.ts";
import { hitsIn, termsOf } from "../search.ts";
import { useShortcuts } from "../shortcuts.ts";
import { useWords } from "../use_words.ts";
import { endPeek, rememberList, startPeek, takeOpened } from "../visited.ts";

/** Every flow of the product, by feature. */
export function FlowsPage() {
  const index = useIndex();
  const query = useSearch({ from: "/{-$line}/" });
  const filters = useMemo(() => filtersFrom(query), [query]);
  const words = useWords(index, filters.q !== "");
  const catalog = useMemo(() => new Catalog(index.flows, words.found), [index, words.found]);
  const navigate = useNavigate();
  const change = (next: Filters): void =>
    // Within the page: Back leaves it instead of undoing each click.
    void navigate({ to: "/{-$line}", search: queryOf(next), replace: true, resetScroll: false });

  // Typing stays quick: the cards may come a moment later.
  const shown = useDeferredValue(filters);
  const flows = useMemo(() => catalog.find(shown), [catalog, shown]);
  const removed = useMemo(
    () => catalog.find({ ...shown, removed: true }).filter((flow) => flow.removed).length,
    [catalog, shown],
  );
  // Until the words inside flows are here, nothing found doesn't mean nothing is there.
  const searching = filters.q !== "" && words.found === undefined && !words.failed;
  const groups = [...Map.groupBy(flows, (flow) => featureOf(flow.id))];

  useEffect(() => {
    rememberList({
      line: index.line,
      page: "flows",
      flows: flows.map(({ id }) => ({ id })),
      query: queryOf(shown),
    });
  }, [index.line, flows, shown]);
  useEffect(() => {
    // A peek that ended with the browser's Back.
    endPeek();
    // Back from a flow: go on from there. Not while someone types a search.
    const opened = takeOpened();
    if (opened !== undefined && document.activeElement === document.body) focusItem(opened);
  }, []);
  const peek = (): boolean => {
    const [feature, name] = focusedItem()?.split("/") ?? [];
    if (feature === undefined || name === undefined) return false;
    startPeek();
    void navigate({
      to: "/{-$line}/flow/$feature/$name",
      params: { feature, name },
      search: { step: "1" },
    });
    return true;
  };
  useShortcuts("Flows", [
    { keys: ["j"], does: "Next flow", run: () => moveFocus("next") },
    { keys: ["k"], does: "Previous flow", run: () => moveFocus("previous") },
    { keys: ["ArrowDown"], does: "The flow below", run: () => moveFocus("down") },
    { keys: ["ArrowUp"], does: "The flow above", run: () => moveFocus("up") },
    { keys: ["ArrowLeft"], does: "The flow to the left", run: () => moveFocus("previous") },
    { keys: ["ArrowRight"], does: "The flow to the right", run: () => moveFocus("next") },
    { keys: ["Enter"], does: "Open it" },
    { keys: [" "], does: "Walk through it, and Esc comes back here", run: peek },
    { keys: ["f"], does: "Filter", run: focusFilters },
    { keys: ["shift+f"], does: "Remove the last filter", run: () => change(withoutLast(filters)) },
    { keys: ["alt+shift+f"], does: "Remove all filters", run: () => change(noFilters) },
  ]);

  return (
    <WithFilters catalog={catalog} filters={filters} onChange={change}>
      <title>{index.project.title}</title>
      <h1 className="sr-only">All flows</h1>
      <ActiveFilters filters={filters} onChange={change} />
      <p role="status" className="flex min-h-8 flex-wrap items-center gap-x-4 text-quiet text-sm">
        <span>
          {searching
            ? "Searching…"
            : flows.length === 0
              ? "No flows"
              : `${plural(flows.length, "flow")} in ${plural(groups.length, "feature")}`}
          {words.failed &&
            ". The words inside flows could not be loaded, so only titles are searched"}
        </span>
        {removed > 0 && (
          <button
            type="button"
            className="rounded underline underline-offset-2 hover:text-ink"
            onClick={() => change({ ...filters, removed: !filters.removed })}
          >
            {filters.removed ? "Hide" : "Show"} {plural(removed, "removed flow")}
          </button>
        )}
      </p>
      {groups.map(([feature, inFeature]) => (
        <section key={feature} aria-labelledby={`feature-${feature}`} className="mb-8">
          <h2 id={`feature-${feature}`} className="mt-2 mb-3 font-semibold text-xl">
            {sentence(feature)}{" "}
            <span className="font-normal text-base text-quiet">{inFeature.length}</span>
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,31rem),1fr))] gap-3">
            {inFeature.map((flow) => (
              <FlowCard
                key={flow.id}
                flow={flow}
                index={index}
                words={words.found?.flows[flow.id]}
                q={shown.q}
              />
            ))}
          </ul>
        </section>
      ))}
      {flows.length === 0 && !searching && (
        <div className="rounded-xl bg-sheet p-10 text-center">
          <p className="font-medium text-lg">Not recorded</p>
          <p className="mt-1 text-quiet">
            No flow matches. The product may still do this: it only means nobody recorded it.
          </p>
        </div>
      )}
    </WithFilters>
  );
}

const FlowCard = memo(function FlowCard({
  flow,
  index,
  words,
  q,
}: {
  flow: FlowSummary;
  index: Index;
  words: Search["flows"][string] | undefined;
  q: string;
}) {
  const [feature = "", name = ""] = flow.id.split("/");
  const variants = Object.entries(flow.variants);
  const variant = lookIn(index, Object.keys(flow.variants));
  const summary = flow.variants[variant];
  if (summary === undefined) return null;
  const terms = termsOf(q);
  const hits = hitsIn(words, terms).slice(0, 3);
  const more = summary.steps - summary.cover.length;
  return (
    <li className="skippable">
      <Link
        to="/{-$line}/flow/$feature/$name"
        params={{ feature, name }}
        search={variant === index.defaultVariant ? {} : { variant }}
        data-item={flow.id}
        className="block h-full scroll-mt-24 scroll-mb-6 focus-visible:-outline-offset-2 rounded-xl border border-line bg-sheet p-4 hover:border-edge"
      >
        <h3 className="mb-2 font-medium text-base">
          <Marked text={flow.title} terms={terms} />
        </h3>
        <FlowChips flow={flow} status={statusIn(index, flow)} />
        <span className="mt-3 grid max-w-2xl grid-cols-6 gap-1.5 sm:gap-2">
          {summary.cover.map((image, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a picture can repeat, its place can't
            <Screen key={at} image={image} alt="" variant={index.variants[variant]} />
          ))}
        </span>
        <span className="mt-3 flex flex-wrap gap-x-3 text-quiet text-sm">
          <span>
            {plural(summary.steps, "screen")}
            {more > 0 && `, ${more} more inside`}
          </span>
          {variants.length > 1 && <span>{plural(variants.length, "variant")}</span>}
        </span>
        {hits.length > 0 && (
          <span className="mt-2 block border-line border-t pt-2 text-sm">
            {hits.map((hit) => (
              <span key={hit.number ?? "around"} className="block">
                {hit.number !== undefined && (
                  <span className="text-quiet tabular-nums">{hit.number}. </span>
                )}
                <Marked text={hit.text} terms={terms} />
              </span>
            ))}
          </span>
        )}
      </Link>
    </li>
  );
});
