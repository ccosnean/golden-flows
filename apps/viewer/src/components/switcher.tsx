import type { Pull } from "@goldenflows/core";
import { Link, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { loadIndex } from "../data.ts";
import { focusItem, moveFocus } from "../focus.ts";
import { dateOf, plural } from "../format.ts";
import { useIndex, usePull, usePulls } from "../line.ts";
import { lineParam } from "../pull.ts";
import { useShortcuts } from "../shortcuts.ts";
import { Chip } from "./chips.tsx";
import { CloseIcon, DownIcon, PullIcon } from "./icons.tsx";
import { Key } from "./key.tsx";
import { Modal } from "./modal.tsx";
import { ReviewLink } from "./outside.tsx";
import { RowTitle } from "./row_title.tsx";

/** How many pull requests that are done with stay in the list. */
const DONE = 20;

/** Says whether this is the product or what a pull request would make of it, and switches. */
export function Switcher() {
  const [open, setOpen] = useState(false);
  const pull = usePull();
  const pulls = usePulls();
  const router = useRouter();
  const switchTo = useSwitch();
  const waiting = pulls.filter(({ state }) => state === "open").length;
  const show = (): void => {
    setOpen(true);
    // There may be new ones since the page was opened.
    void router.invalidate({ filter: ({ routeId }) => routeId === "__root__" });
  };
  useShortcuts("Go to", [
    { keys: ["p"], does: "Pull requests", run: show },
    ...(pull === undefined
      ? []
      : [
          {
            keys: ["shift+p"],
            does: "Back to the current flows",
            run: () => void switchTo(undefined),
          },
        ]),
  ]);
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        aria-haspopup="dialog"
        className={`control min-w-0 ${pull ? "border-transparent bg-mark-soft text-mark-ink" : ""}`}
        onClick={show}
      >
        <PullIcon />
        {pull === undefined ? (
          <>
            Pull requests{waiting > 0 && <span className="text-quiet tabular-nums">{waiting}</span>}
          </>
        ) : (
          <>
            <span className="font-medium tabular-nums">#{pull.number}</span>
            <span className="max-w-56 truncate">{pull.title}</span>
            <DownIcon />
          </>
        )}
        <Key name="p" />
      </button>
      {pull !== undefined && (
        <>
          {pull.url && <ReviewLink url={pull.url} short />}
          <button
            type="button"
            className="control whitespace-nowrap"
            onClick={() => void switchTo(undefined)}
          >
            <CloseIcon /> Back to the current flows
          </button>
        </>
      )}
      {open && <PullList onClose={() => setOpen(false)} onPick={switchTo} />}
    </div>
  );
}

/**
 * Goes to main or a pull request. Someone who looks at a flow stays at it, when it is there too.
 */
function useSwitch(): (pull: number | undefined) => Promise<void> {
  const navigate = useNavigate();
  const router = useRouter();
  const flow = useParams({ strict: false });
  return async (pull) => {
    const params = lineParam(pull);
    // It may have changed since it was looked at last.
    router.clearCache({
      filter: (match) => (match.params as { line?: string }).line === params.line,
    });
    const { feature, name } = flow;
    if (feature !== undefined && name !== undefined) {
      const id = `${feature}/${name}`;
      const there = await loadIndex(params.line).catch(() => undefined);
      const found = there?.flows.find((one) => one.id === id);
      if (found !== undefined) {
        // Compared at once, when this pull request changes it.
        const changed = Object.values(found.variants).some(({ versions }) => versions.length > 1);
        await navigate({
          to: "/{-$line}/flow/$feature/$name",
          params: { ...params, feature, name },
          search: ({ variant }: { variant?: string }) => ({
            ...(variant !== undefined && { variant }),
            ...(pull !== undefined && changed && { compare: "side" as const }),
          }),
        });
        return;
      }
    }
    await navigate({ to: pull === undefined ? "/{-$line}" : "/{-$line}/changes", params });
  };
}

interface PullListProps {
  readonly onClose: () => void;
  readonly onPick: (pull: number | undefined) => Promise<void>;
}

function PullList({ onClose, onPick }: PullListProps) {
  const pulls = usePulls();
  const index = useIndex();
  const current = usePull()?.number;
  const waiting = pulls.filter(({ state }) => state === "open");
  const done = pulls.filter(({ state }) => state !== "open").slice(0, DONE);
  useShortcuts(
    "Pull requests",
    [
      { keys: ["j", "ArrowDown"], does: "Next", run: () => moveFocus("next") },
      { keys: ["k", "ArrowUp"], does: "Previous", run: () => moveFocus("previous") },
      { keys: ["Enter"], does: "Look at it" },
      { keys: ["Escape", "p"], does: "Close", run: onClose },
    ],
    { modal: true },
  );
  useEffect(() => {
    focusItem(`${current ?? "main"}`);
  }, [current]);

  const row = (pull: Pull | undefined, children: ReactNode) => {
    const number = pull?.number;
    return (
      <li key={number ?? "main"} className="flex items-center gap-2">
        <Link
          to={number === undefined ? "/{-$line}" : "/{-$line}/changes"}
          params={lineParam(number)}
          data-item={number ?? "main"}
          activeOptions={{ exact: true }}
          aria-current={number === current ? "true" : undefined}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-well focus-visible:bg-well focus-visible:-outline-offset-2"
          onClick={(event: MouseEvent) => {
            // In a new tab it opens what the link says.
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            onClose();
            if (number !== current) void onPick(number);
          }}
        >
          {children}
        </Link>
        {pull?.url && <ReviewLink url={pull.url} short />}
      </li>
    );
  };
  const pullRow = (pull: Pull) =>
    row(
      pull,
      <>
        <span className="min-w-0 flex-1">
          <RowTitle current={pull.number === current}>{pull.title}</RowTitle>
          <span className="block text-quiet text-sm">
            #{pull.number}
            {pull.author && ` by ${pull.author}`}, {dateOf(pull.updated)}
          </span>
        </span>
        {pull.state === "open" ? (
          <ChangeCounts changes={pull.changes} />
        ) : (
          <Chip>{pull.state === "merged" ? "Merged" : "Closed"}</Chip>
        )}
      </>,
    );
  const newest = index.line === "main" ? index.versions.at(-1) : undefined;
  return (
    <Modal
      label="Pull requests"
      className="m-auto mt-[12vh] max-h-[70vh] w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-line bg-sheet p-3 text-ink shadow-2xl backdrop:bg-black/55"
      onClose={onClose}
    >
      <ul aria-label="The product">
        {row(
          undefined,
          <span className="min-w-0 flex-1">
            <RowTitle current={current === undefined}>Main</RowTitle>
            <span className="block text-quiet text-sm">
              The product as it is{newest && `, at ${newest.label} from ${dateOf(newest.date)}`}
            </span>
          </span>,
        )}
      </ul>
      <h2 className="mt-3 mb-1 px-3 text-quiet text-sm">Open pull requests</h2>
      {waiting.length > 0 ? (
        <ul aria-label="Open pull requests">{waiting.map(pullRow)}</ul>
      ) : (
        <p className="px-3 py-2 text-quiet">
          None. One shows up here once its flows are built with <code>--pull</code>.
        </p>
      )}
      {done.length > 0 && (
        <>
          <h2 className="mt-3 mb-1 px-3 text-quiet text-sm">Merged and closed</h2>
          <ul aria-label="Merged and closed">{done.map(pullRow)}</ul>
        </>
      )}
    </Modal>
  );
}

/** What it changes, in a glance. */
function ChangeCounts({ changes }: Pick<Pull, "changes">) {
  const { changed, new: added, removed, unexpected = 0 } = changes;
  if (changed + added + removed === 0) return <Chip>No flow changes</Chip>;
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {unexpected > 0 && <Chip look="fault">{unexpected} not expected</Chip>}
      {changed > 0 && <Chip look="mark">{plural(changed, "flow")} changed</Chip>}
      {added > 0 && <Chip look="good">{added} new</Chip>}
      {removed > 0 && <Chip>{removed} removed</Chip>}
    </span>
  );
}
