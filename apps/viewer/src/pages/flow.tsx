import {
  type Flow,
  type FlowSummary,
  type Index,
  type Step,
  type StepChange,
  sameScreen,
  type Version,
} from "@goldenflows/core";
import { Link, useLoaderData, useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { textOf } from "../address.ts";
import { Chip } from "../components/chips.tsx";
import {
  ArrowIcon,
  BackIcon,
  CheckIcon,
  DownIcon,
  NextIcon,
  PlayIcon,
  UpIcon,
} from "../components/icons.tsx";
import { Key } from "../components/key.tsx";
import { Outside } from "../components/outside.tsx";
import { FlowReport } from "../components/report.tsx";
import { Hotspot, Screen } from "../components/screen.tsx";
import { Segments } from "../components/segments.tsx";
import { VariantControls, variantShortcuts } from "../components/variant_controls.tsx";
import { featureOf, labelOf } from "../filters.ts";
import { focusedItem, focusItem, moveFocus } from "../focus.ts";
import { dateOf, flagText, human, sentence } from "../format.ts";
import { useIndex, useReport } from "../line.ts";
import { lookIn, rememberLook } from "../look.ts";
import { statuses, statusIn } from "../pull.ts";
import { orderOf } from "../report.ts";
import { useSeen } from "../seen.ts";
import { type Shortcut, useShortcuts } from "../shortcuts.ts";
import { axisChoices } from "../variants.ts";
import { endPeek, listFrom, type Neighbours, neighboursOf, rememberFlow } from "../visited.ts";
import { stepStatuses, summaryOfChange } from "./change_text.ts";
import { Comparison, viewTitles } from "./compare.tsx";
import {
  type CompareView,
  compareViews,
  type FlowPageData,
  type FlowQuery,
  versionName,
} from "./flow_data.ts";
import { Walk } from "./walk.tsx";

export function FlowPage() {
  const data = useLoaderData({ from: "/{-$line}/flow/$feature/$name" });
  return data && <Journey data={data} />;
}

/** One journey, screen by screen. */
function Journey({ data }: { data: FlowPageData }) {
  const index = useIndex();
  const search = useSearch({ from: "/{-$line}/flow/$feature/$name" });
  const { flow, summary, change } = data;
  const go = useGo({ index, data });
  const navigate = useNavigate();
  const list = listFrom(index.line);
  const report = useReport();
  const seen = useSeen();
  const isChange = statusIn(index, summary) !== undefined;
  const neighbours = neighboursOf(
    summary.id,
    report === undefined ? everyFlow(index, summary) : orderOf(report, summary.id),
    list.flows.map(({ id }) => id),
  );
  const comparing = data.change && search.compare;
  const compare = (view: CompareView | undefined): void => go({ compare: view });
  const showSame = (): void => go({ same: search.same ? undefined : "yes" });
  // An address can name a screen that another version or variant doesn't have.
  const walking = search.step && Math.min(Number(search.step), flow.steps.length);
  const axes = axisChoices(index, Object.keys(summary.variants), data.variant);
  const pick = (variant: string): void => {
    rememberLook(index, variant);
    go({ variant });
  };
  const walk = (step: number | undefined): void => go({ step });

  useEffect(() => rememberFlow(summary.id), [summary.id]);
  const walked = useRef<number>(undefined);
  useEffect(() => {
    if (walking) walked.current = walking;
    else if (walked.current !== undefined) {
      // Back from walking through: go on from the screen it ended on.
      focusItem(`${walked.current}`);
      walked.current = undefined;
    }
  }, [walking]);

  const visit = (id: string | undefined): void => {
    if (id === undefined) return;
    void navigate({ ...addressOf(id, data, index, search), replace: true });
  };
  const around: Shortcut[] = [
    { keys: ["j"], does: "Next flow", run: () => visit(neighbours?.next) },
    { keys: ["k"], does: "Previous flow", run: () => visit(neighbours?.previous) },
  ];
  const at = data.versions.indexOf(data.version);
  const older = data.versions[at + 1];
  const newer = data.versions[at - 1];
  const versions: Shortcut[] =
    data.versions.length > 1
      ? [
          {
            keys: ["["],
            does: "Older version",
            run: () => older !== undefined && go({ version: older }),
          },
          {
            keys: ["]"],
            does: "Newer version",
            run: () => newer !== undefined && go({ version: newer }),
          },
        ]
      : [];
  useShortcuts("This flow", [
    {
      keys: [" "],
      does: "Walk through it, from the screen you are at",
      run: () => walk(Number(focusedItem()) || 1),
    },
    { keys: ["ArrowRight"], does: "Next screen", run: () => moveFocus("next") },
    { keys: ["ArrowLeft"], does: "Previous screen", run: () => moveFocus("previous") },
    ...variantShortcuts({ axes, onPick: pick }),
    ...(data.change
      ? [
          {
            keys: ["c"],
            does: comparing ? "Stop comparing" : "Compare with before",
            run: () => compare(comparing ? undefined : "side"),
          },
        ]
      : []),
    ...(comparing
      ? [
          {
            keys: ["v"],
            does: "Compare in another way",
            run: () =>
              compare(compareViews[(compareViews.indexOf(comparing) + 1) % compareViews.length]),
          },
          {
            keys: ["u"],
            does: search.same ? "Hide unchanged screens" : "Show unchanged screens",
            run: showSame,
          },
        ]
      : []),
    ...versions,
    ...around,
    ...(isChange
      ? [{ keys: ["e"], does: "Mark it as seen, or not", run: () => seen.toggle(summary.id) }]
      : []),
    {
      keys: ["Escape"],
      does: "Back to the list",
      run: () => void navigate({ to: pages[list.page].to, search: list.query }),
    },
  ]);

  const { width = 393, height = 852 } = index.variants[data.variant] ?? {};
  const gone = (change?.steps ?? []).filter((step) => step.status === "removed");
  return (
    <article className="max-lg:flex max-lg:flex-col max-lg:gap-5 px-4 py-5 sm:px-6 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:py-0">
      <title>{`${flow.title} · ${index.project.title}`}</title>
      <header className="lg:col-start-2 lg:pt-5">
        <div className="flex items-center justify-between gap-4 text-quiet text-sm">
          <nav aria-label="Where this is" className="flex items-center gap-1.5">
            <Link
              to={pages[list.page].to}
              search={list.query}
              className="-ml-1 inline-flex items-center gap-1 rounded hover:text-ink"
            >
              <BackIcon />{" "}
              {list.page === "flows" && Object.keys(list.query).length > 0
                ? "Results"
                : pages[list.page].title}
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              to="/{-$line}"
              search={{ feature: [featureOf(summary.id)] }}
              className="rounded hover:text-ink"
            >
              {sentence(featureOf(summary.id))}
            </Link>
          </nav>
          {neighbours && neighbours.count > 1 && (
            <Around neighbours={neighbours} link={(id) => addressOf(id, data, index, search)} />
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-semibold text-2xl tracking-tight">{flow.title}</h1>
          <Chip look={flow.kind === "unhappy" ? "fault" : "plain"}>
            {labelOf("kind", flow.kind)}
          </Chip>
        </div>
        {report && <FlowReport report={report} id={summary.id} />}
        {data.removedIn !== undefined && (
          <p className="mt-3 max-w-prose rounded-lg bg-fault-soft px-4 py-2.5 text-fault">
            This flow was removed in <VersionLink version={index.versions[data.removedIn]} />. This
            is how it looked before.
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <ChangeLine index={index} data={data} />
          {change !== undefined && (
            <button
              type="button"
              className="control"
              aria-pressed={comparing !== undefined}
              onClick={() => compare(comparing ? undefined : "side")}
            >
              {comparing ? "Stop comparing" : "Compare"} <Key name="c" />
            </button>
          )}
          {isChange && (
            <button
              type="button"
              className={`control ${seen.has(summary.id) ? "border-transparent bg-good-soft text-good" : ""}`}
              aria-pressed={seen.has(summary.id)}
              onClick={() => seen.toggle(summary.id)}
            >
              {seen.has(summary.id) && <CheckIcon />} Seen <Key name="e" />
            </button>
          )}
        </div>
      </header>

      <aside
        aria-label="How it is shown"
        // On a phone its parts lie among the rest of the page, with the facts after the screens.
        className="max-lg:contents lg:sticky lg:top-14 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:-ml-6 lg:grid lg:h-[calc(100dvh-3.5rem)] lg:content-start lg:gap-6 lg:overflow-y-auto lg:border-line lg:border-r lg:px-6 lg:py-5"
      >
        <button
          type="button"
          className="control control-main justify-center"
          aria-keyshortcuts="Space"
          onClick={() => walk(1)}
        >
          <PlayIcon /> Walk through <Key name=" " />
        </button>
        {axes.length > 0 && (
          <Panel title="Variant">
            <VariantControls axes={axes} onPick={pick} />
          </Panel>
        )}
        {comparing && (
          <Panel title="Compare">
            <CompareControls index={index} data={data} view={comparing} go={go} />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-ink"
                checked={search.same === "yes"}
                onChange={showSame}
              />
              Show unchanged screens
              <span className="ml-auto">
                <Key name="u" />
              </span>
            </label>
          </Panel>
        )}
        <Panel title="Version">
          <VersionPicker index={index} data={data} go={go} older={older} newer={newer} />
        </Panel>
        <Facts flow={flow} />
      </aside>

      <div className="lg:col-start-2 lg:mt-5 lg:pb-10">
        {comparing ? (
          <Comparison
            index={index}
            data={data}
            view={comparing}
            same={search.same === "yes"}
            width={shownWidth(width, height)}
            onShowSame={showSame}
          />
        ) : (
          <>
            <ol
              className="grid gap-x-6 gap-y-9 sm:grid-cols-[repeat(auto-fill,minmax(0,var(--screen)))]"
              style={{ "--screen": `${shownWidth(width, height)}px` } as React.CSSProperties}
            >
              {flow.steps.map((step, position) => (
                <StepFigure
                  // biome-ignore lint/suspicious/noArrayIndexKey: a step's name can repeat, its place can't
                  key={position}
                  step={step}
                  number={position + 1}
                  before={flow.steps[position - 1]}
                  variant={index.variants[data.variant]}
                  change={change?.steps.find((one) => one.after === step)}
                />
              ))}
            </ol>
            {flow.outcome && (
              <p className="mt-8 max-w-prose rounded-xl bg-sheet px-5 py-4">
                <span className="text-quiet">How it ends: </span>
                {flow.outcome}
              </p>
            )}
            {gone.length > 0 && (
              <p className="mt-5 text-quiet">
                Screens this version removed:{" "}
                {gone.map((step) => human(step.before?.name ?? "")).join(", ")}
              </p>
            )}
          </>
        )}
      </div>
      {walking && (
        <Walk
          index={index}
          data={data}
          axes={axes}
          number={walking}
          onMove={walk}
          onPick={pick}
          onClose={() => (endPeek() ? history.back() : walk(undefined))}
          around={[...versions, ...around]}
        />
      )}
    </article>
  );
}

/** Screens keep their proportions to each other: a small phone looks small next to a tablet. */
const shownWidth = (width: number, height: number): number =>
  Math.round(Math.min(width * 0.61, width > height ? 560 : 380));

const pages = {
  flows: { to: "/{-$line}", title: "All flows" },
  changes: { to: "/{-$line}/changes", title: "What changed" },
} as const;

/** The flows to go through from an address that was opened on its own. */
function everyFlow(index: Index, shown: FlowSummary): string[] {
  // In a pull request, what it changes, as the page with its changes has it.
  if (statusIn(index, shown) !== undefined) {
    return statuses.flatMap((status) =>
      index.flows.filter((flow) => statusIn(index, flow) === status).map(({ id }) => id),
    );
  }
  return index.flows.filter((flow) => !flow.removed).map(({ id }) => id);
}

/** The address of another flow in the list, shown the same way as this one. */
function addressOf(
  id: string,
  { variant, summary }: FlowPageData,
  index: Index,
  search: FlowQuery,
) {
  const [feature = "", name = ""] = id.split("/");
  const { page, flows, query } = listFrom(index.line);
  const stop = flows.find((one) => one.id === id);
  // A change can be in some variants only: then it is shown in one of those.
  const recorded =
    stop?.variants ?? Object.keys(index.flows.find((one) => one.id === id)?.variants ?? {});
  // This flow may not have what was picked. The next one can. An address with another variant goes first.
  const isPicked = lookIn(index, Object.keys(summary.variants)) === variant;
  const shown = lookIn(index, recorded, isPicked ? undefined : variant);
  const range = page === "changes" && stop !== undefined ? query : {};
  const from = textOf(range["from"]);
  const to = textOf(range["to"]);
  const next: FlowQuery = {
    ...(shown !== index.defaultVariant && { variant: shown }),
    ...(search.compare && { compare: search.compare }),
    ...(from && { with: from }),
    ...(to && { version: to }),
    ...(search.step && { step: "1" }),
  };
  return {
    to: "/{-$line}/flow/$feature/$name",
    params: { feature, name },
    search: next,
  } as const;
}

function Around({
  neighbours,
  link,
}: {
  neighbours: Neighbours;
  link: (id: string) => ReturnType<typeof addressOf>;
}) {
  const { position, count, previous, next } = neighbours;
  const look = "inline-flex items-center gap-1 rounded-md px-1.5 py-1";
  const go = (id: string | undefined, children: ReactNode, label: string) =>
    id === undefined ? (
      <span className={`${look} opacity-45`}>{children}</span>
    ) : (
      <Link {...link(id)} replace aria-label={label} className={`${look} hover:text-ink`}>
        {children}
      </Link>
    );
  return (
    <nav aria-label="Other flows" className="flex items-center gap-1">
      <span className="mr-1 whitespace-nowrap tabular-nums">
        {position} of {count}
      </span>
      {/* As the keys lie on the keyboard: J is left of K. */}
      {go(
        next,
        <>
          <DownIcon /> <Key name="j" />
        </>,
        "Next flow",
      )}
      {go(
        previous,
        <>
          <UpIcon /> <Key name="k" />
        </>,
        "Previous flow",
      )}
    </nav>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-2.5 font-semibold">{title}</h2>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

/** What the journey is based on: what someone needs to know before trusting a screen. */
function Facts({ flow }: { flow: Flow }) {
  const conditions = Object.entries(flow.conditions ?? {});
  const flags = Object.entries(flow.flags ?? {});
  return (
    <dl className="min-w-0 space-y-3.5 border-line border-t pt-5 max-lg:order-last">
      {flow.entry && <Fact name="Starts at">{flow.entry}</Fact>}
      {conditions.length > 0 && (
        <Fact name="Based on">
          {conditions.map(([name, value]) => (
            <Chip key={name} look="outline">
              <span className="text-quiet">{human(name)}</span> {value}
            </Chip>
          ))}
        </Fact>
      )}
      {flags.length > 0 && (
        <Fact name="Feature flags">
          {flags.map(([name, value]) => (
            <Chip key={name} look="outline">
              <span className="font-mono text-xs">{name}</span> {flagText(value)}
            </Chip>
          ))}
        </Fact>
      )}
      {(flow.tags ?? []).length > 0 && (
        <Fact name="Tags">
          {flow.tags?.map((tag) => (
            <Link
              key={tag}
              to="/{-$line}"
              search={{ tag: [tag] }}
              className="rounded hover:underline"
            >
              <Chip>#{tag}</Chip>
            </Link>
          ))}
        </Fact>
      )}
      {(flow.owners ?? []).length > 0 && <Fact name="Ask">{flow.owners?.join(", ")}</Fact>}
      {(flow.links ?? []).length > 0 && (
        <Fact name="More">
          {flow.links?.map((link) => (
            <Outside key={link.url} href={link.url}>
              {link.title}
            </Outside>
          ))}
        </Fact>
      )}
    </dl>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-quiet text-sm">{name}</dt>
      <dd className="mt-1 flex flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}

function VersionLink({ version }: { version: Version | undefined }) {
  if (version === undefined) return null;
  const text = version.summary ? `${version.label} (${version.summary})` : version.label;
  return version.url ? <Outside href={version.url}>{text}</Outside> : <strong>{text}</strong>;
}

interface PickerProps {
  readonly index: Index;
  readonly data: FlowPageData;
}

interface Destination {
  readonly version?: number;
  readonly variant?: string;
  /** Which screen to walk through from. Undefined closes it. */
  readonly step?: number | undefined;
  readonly compare?: CompareView | undefined;
  readonly with?: number;
  readonly same?: "yes" | undefined;
}

/** Goes to another view of the same flow. Back leaves the flow instead of undoing each click. */
function useGo({ index, data }: PickerProps) {
  const navigate = useNavigate();
  const search = useSearch({ from: "/{-$line}/flow/$feature/$name" });
  const [feature = "", name = ""] = data.summary.id.split("/");
  return (to: Destination): void => {
    const { version = data.version, variant = data.variant } = to;
    // Without a version the address keeps showing the newest one.
    const newest = data.versions[0] === version;
    // The one to compare with is picked for a version, so another version starts over.
    const base =
      to.with === undefined
        ? version === data.version
          ? search.with
          : undefined
        : versionName(index, to.with);
    const { step, compare, same } = { ...search, ...to };
    const next: FlowQuery = {
      ...(!newest && { version: versionName(index, version) }),
      ...(variant !== index.defaultVariant && { variant }),
      ...(step && { step: `${step}` }),
      ...(compare && { compare }),
      ...(base && { with: base }),
      ...(same && { same }),
    };
    void navigate({
      to: "/{-$line}/flow/$feature/$name",
      params: { feature, name },
      search: next,
      replace: true,
      resetScroll: false,
    });
  };
}

/** What to compare with, and how. */
function CompareControls({
  index,
  data,
  view,
  go,
}: PickerProps & { view: CompareView; go: (to: Destination) => void }) {
  const older = data.versions.filter((version) => version < data.version);
  return (
    <>
      <Segments
        label="View"
        heading={
          <>
            View
            <span className="ml-auto">
              <Key name="v" />
            </span>
          </>
        }
        chosen={view}
        segments={compareViews.map((id) => ({ id, title: viewTitles[id] }))}
        onPick={(compare) => go({ compare })}
      />
      {older.length > 1 && (
        <VersionSelect
          label="Compare with"
          index={index}
          versions={older}
          value={data.before}
          onPick={(version) => go({ with: version })}
        />
      )}
    </>
  );
}

function VersionSelect({
  label,
  index,
  versions,
  value,
  onPick,
}: {
  label: string;
  index: Index;
  versions: readonly number[];
  value: number | undefined;
  onPick: (version: number) => void;
}) {
  const name = (at: number): string => {
    const found = index.versions[at];
    if (found === undefined) return "";
    const what = found.summary ? ` · ${found.summary.slice(0, 60)}` : "";
    return `${found.label} · ${dateOf(found.date)}${what}`;
  };
  return (
    <div className="relative">
      <select
        className="control control-select"
        aria-label={label}
        value={value}
        onChange={(event) => onPick(Number(event.target.value))}
      >
        {versions.map((one) => (
          <option key={one} value={one}>
            {name(one)}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-quiet">
        <DownIcon />
      </span>
    </div>
  );
}

interface VersionPickerProps extends PickerProps {
  readonly go: (to: Destination) => void;
  readonly older: number | undefined;
  readonly newer: number | undefined;
}

function VersionPicker({ index, data, go, older, newer }: VersionPickerProps) {
  const { versions, version } = data;
  if (versions.length === 1 && index.line !== "main") {
    return (
      <p className="text-quiet text-sm">
        {data.isNew
          ? "Only with this pull request."
          : data.removedIn === undefined
            ? "Not changed by this pull request."
            : "Gone with this pull request."}
      </p>
    );
  }
  if (versions.length === 1) {
    return (
      <p className="text-quiet text-sm">
        Unchanged since {index.versions[version]?.label},{" "}
        {dateOf(index.versions[version]?.date ?? "")}
      </p>
    );
  }
  return (
    <>
      <VersionSelect
        label="Version"
        index={index}
        versions={versions}
        value={version}
        onPick={(one) => go({ version: one })}
      />
      <div className="flex items-center justify-between gap-2 text-quiet text-sm">
        <button
          type="button"
          className="control px-2.5 text-ink"
          aria-label="Older version"
          aria-disabled={older === undefined}
          onClick={() => older !== undefined && go({ version: older })}
        >
          <BackIcon /> <Key name="[" />
        </button>
        <span className="tabular-nums">
          {versions.length - versions.indexOf(version)} of {versions.length}
        </span>
        <button
          type="button"
          className="control px-2.5 text-ink"
          aria-label="Newer version"
          aria-disabled={newer === undefined}
          onClick={() => newer !== undefined && go({ version: newer })}
        >
          <Key name="]" /> <NextIcon />
        </button>
      </div>
    </>
  );
}

/** What this version changed, in one line: the screens below are marked. */
function ChangeLine({ index, data }: PickerProps) {
  const { change, before, version } = data;
  const shown = index.versions[version];
  if (data.isNew && index.line !== "main") {
    return <p className="font-medium text-good">New in {shown?.label}</p>;
  }
  if (change === undefined || before === undefined) return null;
  return (
    <p className="max-w-prose text-quiet">
      <span className="font-medium text-ink">{summaryOfChange(change)}</span> since{" "}
      {index.versions[before]?.label}
      {shown?.author && `, by ${shown.author}`}
      {shown?.summary && (
        <>: {shown.url ? <Outside href={shown.url}>{shown.summary}</Outside> : shown.summary}</>
      )}
    </p>
  );
}

interface StepProps {
  readonly step: Step;
  readonly number: number;
  readonly before: Step | undefined;
  readonly variant: Index["variants"][string] | undefined;
  readonly change: StepChange | undefined;
}

function StepFigure({ step, number, before, variant, change }: StepProps) {
  const changed = change && change.status !== "same" && stepStatuses[change.status];
  return (
    <li>
      <figure className="max-sm:grid max-sm:grid-cols-[55%_1fr] max-sm:gap-x-4">
        <figcaption className="mb-2 flex min-h-7 items-start gap-2 max-sm:col-span-2">
          <span className="text-quiet tabular-nums">{number}</span>
          <span className="min-w-0 flex-1 font-medium">{sentence(step.name)}</span>
          {changed && <Chip look="mark">{changed}</Chip>}
        </figcaption>
        <Link
          to="."
          search={(before: FlowQuery) => ({ ...before, step: `${number}` })}
          replace
          resetScroll={false}
          data-item={number}
          title="Walk through from here"
          className="has-hotspot block scroll-mt-32 scroll-mb-6 self-start rounded-screen hover:outline-2 hover:outline-edge hover:outline-offset-2"
        >
          <Screen
            image={step.image}
            alt={`${human(step.name)}, screen ${number}`}
            variant={variant}
          >
            <Hotspot action={step.action} />
          </Screen>
        </Link>
        <div className="space-y-2 sm:mt-3">
          {step.action && (
            <p className="flex items-start gap-2 font-medium">
              <span className="mt-1.5">
                <ArrowIcon />
              </span>
              {step.action.text}
            </p>
          )}
          {sameScreen(before, step) && <p className="text-quiet text-sm">Same screen as before</p>}
          {step.note && <p className="text-quiet text-sm">{step.note}</p>}
          {step.masks && (
            <p className="text-quiet text-sm">
              Covered in the picture:{" "}
              {[...new Set(step.masks.map(({ reason }) => reason))].join(", ")}
            </p>
          )}
          {step.problem && (
            <p className="rounded-lg bg-mark-soft px-3 py-2 text-mark-ink text-sm">
              <strong className="font-medium">Known issue:</strong> {step.problem.text}
              {step.problem.url && (
                <>
                  {" "}
                  <Outside href={step.problem.url}>Ticket</Outside>
                </>
              )}
            </p>
          )}
        </div>
      </figure>
    </li>
  );
}
