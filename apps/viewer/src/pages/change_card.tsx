import {
  compareFlows,
  type Flow,
  type FlowChange,
  type FlowDifference,
  type Index,
  type JudgedFlow,
} from "@golden-flows/core";
import { Link } from "@tanstack/react-router";
import { memo, type ReactNode, useEffect, useState } from "react";
import { FlowChips } from "../components/chips.tsx";
import { CheckIcon } from "../components/icons.tsx";
import { Key } from "../components/key.tsx";
import { ChangedScreen, Screen } from "../components/screen.tsx";
import { loadFlow } from "../data.ts";
import { human, plural } from "../format.ts";
import { useNear } from "../use_near.ts";
import { variantTitle } from "../variants.ts";
import { summaryOfChange } from "./change_text.ts";
import { type ChangesData, rangeQuery } from "./changes_data.ts";
import { type FlowQuery, versionName } from "./flow_data.ts";

/** Where a flow is shown as it changed. */
export function addressOf(
  index: Index,
  { flow, status, variants }: FlowDifference,
  { from, to }: Pick<ChangesData, "from" | "to">,
) {
  const [feature = "", name = ""] = flow.id.split("/");
  const variant = shownVariant(index, variants);
  const range = rangeQuery(index, from, to);
  const search: FlowQuery = {
    ...(variant !== index.defaultVariant && { variant }),
    ...(status === "changed" && { compare: "side" }),
    ...(range.from && { with: versionName(index, from) }),
    ...(range.to && { version: versionName(index, to) }),
  };
  return { params: { feature, name }, search };
}

const shownVariant = (index: Index, variants: FlowDifference["variants"]): string =>
  Object.hasOwn(variants, index.defaultVariant)
    ? index.defaultVariant
    : (Object.keys(variants)[0] ?? "");

/** How many changed screens a card shows. */
const PAIRS = 3;

interface CardProps {
  readonly difference: FlowDifference;
  readonly index: Index;
  readonly data: ChangesData;
  readonly judged: JudgedFlow | undefined;
  /** Undefined on the main line, where nobody reviews anything. */
  readonly seen: boolean | undefined;
  readonly onSeen: (flow: string) => void;
  /** How many flows have only changes that this one shows. */
  readonly standsFor: number;
  readonly opened: boolean;
  readonly onOpen: (flow: string) => void;
}

export const ChangeCard = memo(function ChangeCard({
  difference,
  index,
  data,
  judged,
  seen,
  onSeen,
  standsFor,
  opened,
  onOpen,
}: CardProps) {
  const { flow, status, variants } = difference;
  const { params, search } = addressOf(index, difference, data);
  const variant = shownVariant(index, variants);
  const [near, isNear] = useNear<HTMLLIElement>();
  const change = useChange(index, data, variants[variant], isNear);
  const recorded = Object.keys(flow.variants).length;
  const only = Object.keys(variants);
  const some = change?.steps.filter((step) => step.status !== "same") ?? [];
  return (
    <li
      ref={near}
      // Its parts lie on the lines of the row, so the pictures of all cards in it start at one height.
      className={`group mb-3 rounded-xl border border-line bg-sheet has-[a:hover]:border-edge ${
        seen === undefined ? "row-span-3" : "row-span-4"
      } ${seen ? "self-start" : "grid grid-rows-subgrid"}`}
    >
      <Link
        to="/{-$line}/flow/$feature/$name"
        params={params}
        search={search}
        data-item={flow.id}
        className={`scroll-mt-24 scroll-mb-6 rounded-xl p-4 focus-visible:-outline-offset-2 ${
          seen ? "block" : "row-span-3 grid grid-rows-subgrid"
        }`}
      >
        <div>
          <h3 className="mb-2 font-medium text-base">{flow.title}</h3>
          <FlowChips flow={flow} status={judged && status} />
        </div>
        {!seen && (
          <div className="mt-3 space-y-1 text-sm">
            {judged?.reason && <p>{judged.reason}</p>}
            <p className={judged?.reason ? "text-quiet" : ""}>
              {status !== "changed"
                ? plural(change?.steps.length ?? 0, "screen")
                : change === undefined
                  ? "…"
                  : summaryOfChange(change)}
              {only.length < recorded && (
                <span className="text-quiet">
                  {" "}
                  only in {only.map((one) => variantTitle(index, one)).join(" and ")}
                </span>
              )}
            </p>
          </div>
        )}
        {seen ? null : status === "changed" ? (
          <div className="mt-3">
            <span className="grid min-h-32 grid-cols-3 gap-x-4 gap-y-3">
              {some.slice(0, PAIRS).map((step) => (
                <span key={`${step.status} ${step.number}`} className="block min-w-0">
                  <span className="grid grid-cols-2 gap-1.5">
                    {step.before ? (
                      <Screen image={step.before.image} alt="" variant={index.variants[variant]} />
                    ) : (
                      <Gap>New</Gap>
                    )}
                    {step.after ? (
                      <ChangedScreen
                        image={step.after.image}
                        before={step.status === "screen" ? step.before?.image : undefined}
                        alt=""
                        small
                        variant={index.variants[variant]}
                      />
                    ) : (
                      <Gap>Gone</Gap>
                    )}
                  </span>
                  <span className="mt-1 block truncate text-quiet text-xs">
                    {step.number}. {human((step.after ?? step.before)?.name ?? "")}
                  </span>
                </span>
              ))}
            </span>
            {some.length > PAIRS && (
              <span className="mt-2 block text-quiet text-sm">
                {plural(some.length - PAIRS, "more screen")} inside
              </span>
            )}
          </div>
        ) : (
          <span
            className={`mt-3 grid max-w-2xl grid-cols-6 self-start gap-1.5 sm:gap-2 ${status === "removed" ? "opacity-60" : ""}`}
          >
            {(flow.variants[variant]?.cover ?? []).map((image, at) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a picture can repeat, its place can't
              <Screen key={at} image={image} alt="" variant={index.variants[variant]} />
            ))}
          </span>
        )}
      </Link>
      {seen !== undefined && (
        <div className="flex flex-wrap items-center gap-2 border-line border-t px-4 py-2.5">
          {standsFor > 0 && (
            <button
              type="button"
              className="control"
              aria-expanded={opened}
              onClick={() => onOpen(flow.id)}
            >
              {opened ? "Hide" : "Show"} {plural(standsFor, "flow")} with the same change
            </button>
          )}
          <button
            type="button"
            className={`control ml-auto ${seen ? "border-transparent bg-good-soft text-good" : ""}`}
            aria-pressed={seen}
            aria-label={`Seen: ${flow.title}`}
            onClick={() => onSeen(flow.id)}
          >
            {seen && <CheckIcon />} Seen{" "}
            <span className="hidden group-focus-within:contents">
              <Key name="e" />
            </span>
          </button>
        </div>
      )}
    </li>
  );
});

function Gap({ children }: { children: ReactNode }) {
  return (
    <span className="grid place-items-center rounded-screen border border-line border-dashed text-quiet text-xs">
      {children}
    </span>
  );
}

/** What is different inside a flow, once someone comes close to it. */
function useChange(
  index: Index,
  { from, to }: ChangesData,
  documents: FlowDifference["variants"][string] | undefined,
  wanted: boolean,
): FlowChange | undefined {
  const [change, setChange] = useState<FlowChange>();
  const { before, after } = documents ?? {};
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    const load = async (id: string | undefined): Promise<Flow | undefined> =>
      id === undefined ? undefined : loadFlow(id);
    const pictures = index.versions[from]?.renderer.family === index.versions[to]?.renderer.family;
    Promise.all([load(before), load(after)]).then(
      ([old, now]) => current && setChange(compareFlows(old, now, { pictures })),
      // The page of the flow says what is wrong with it.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [index, from, to, before, after, wanted]);
  return change;
}
