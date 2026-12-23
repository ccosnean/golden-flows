import type { Index, Step } from "@golden-flows/core";
import { useEffect, useState } from "react";
import { ActionIcon, BackIcon, CloseIcon, NextIcon } from "../components/icons.tsx";
import { Key } from "../components/key.tsx";
import { Modal } from "../components/modal.tsx";
import { placeOf, Screen } from "../components/screen.tsx";
import { VariantControls, variantShortcuts } from "../components/variant_controls.tsx";
import { pictureAddress } from "../data.ts";
import { human, sentence } from "../format.ts";
import { type Shortcut, useShortcuts } from "../shortcuts.ts";
import type { AxisChoices } from "../variants.ts";
import type { FlowPageData } from "./flow_data.ts";

interface WalkProps {
  readonly index: Index;
  readonly data: FlowPageData;
  readonly axes: readonly AxisChoices[];
  /** The screen that is shown, from 1. */
  readonly number: number;
  readonly onMove: (number: number) => void;
  readonly onPick: (variant: string) => void;
  readonly onClose: () => void;
  /** The shortcuts to go to another version or another flow. */
  readonly around: readonly Shortcut[];
}

/** The journey one screen at a time, moved on by doing what the user does. */
export function Walk({ index, data, axes, number, onMove, onPick, onClose, around }: WalkProps) {
  const { steps, title } = data.flow;
  const step = steps[number - 1];
  const count = steps.length;
  const last = number === count;
  useEffect(() => {
    // The next screen is there before anyone asks for it.
    for (const near of [steps[number], steps[number - 2]]) {
      if (near) new Image().src = pictureAddress(near.image);
    }
  }, [steps, number]);

  const move = (to: number): void => {
    if (to >= 1 && to <= count && to !== number) onMove(to);
  };
  useShortcuts(
    "Walking through",
    [
      { keys: ["ArrowRight", " "], does: "Next screen", run: () => move(number + 1) },
      { keys: ["ArrowLeft", "shift+ "], does: "Previous screen", run: () => move(number - 1) },
      { keys: ["Home"], does: "First screen", run: () => move(1) },
      { keys: ["End"], does: "Last screen", run: () => move(count) },
      ...variantShortcuts({ axes, onPick }),
      ...around,
      { keys: ["Escape"], does: "Close", run: onClose },
    ],
    { modal: true },
  );
  if (step === undefined) return null;
  const variant = index.variants[data.variant];
  const version = index.versions[data.version];

  return (
    <Modal
      label={`Walk through: ${title}`}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-table text-ink"
      onClose={onClose}
    >
      <div className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-line border-b bg-sheet px-4 py-2.5 sm:px-6">
          <h2 className="min-w-0 flex-1 truncate font-semibold">
            {title}
            {version && <span className="font-normal text-quiet"> at {version.label}</span>}
          </h2>
          <span className="flex flex-wrap items-center gap-x-5 gap-y-2 max-sm:order-last max-sm:w-full">
            <VariantControls axes={axes} onPick={onPick} inline />
          </span>
          <button type="button" className="control" onClick={onClose}>
            <CloseIcon /> Close <Key name="Escape" />
          </button>
        </header>
        <Stage
          // What is pointed at belongs to one screen.
          key={`${data.variant} ${number}`}
          step={step}
          number={number}
          data={data}
          variant={variant}
          onDone={() => move(number + 1)}
        />
        <footer className="flex items-center gap-3 border-line border-t bg-sheet px-4 py-2.5 sm:px-6">
          <button
            type="button"
            className="control"
            aria-disabled={number === 1}
            onClick={() => move(number - 1)}
          >
            <BackIcon /> <span className="max-sm:sr-only">Previous</span> <Key name="ArrowLeft" />
          </button>
          <Progress steps={steps} number={number} onMove={move} />
          <button
            type="button"
            className="control control-main"
            onClick={() => move(last ? 1 : number + 1)}
          >
            {last ? "Start again" : "Next"}
            {!last && <NextIcon />}
            {!last && <Key name="ArrowRight" />}
          </button>
        </footer>
      </div>
    </Modal>
  );
}

interface StageProps {
  readonly step: Step;
  readonly number: number;
  readonly data: FlowPageData;
  readonly variant: Index["variants"][string] | undefined;
  readonly onDone: () => void;
}

function Stage({ step, number, data, variant, onDone }: StageProps) {
  const { flow } = data;
  const { action } = step;
  const [pointed, setPointed] = useState(false);
  const [missed, miss] = useMoment(900);
  const { width = 393, height = 852 } = variant ?? {};
  const last = number === flow.steps.length;
  return (
    <div className="grid min-h-0 flex-1 max-lg:grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="p-4 sm:p-6">
        <div className="fit grid h-full place-items-center">
          <span
            className="block"
            style={{ width: `min(100cqw, ${(100 * width) / height}cqh, ${width}px)` }}
          >
            <Screen
              image={step.image}
              alt={`${human(step.name)}, screen ${number}`}
              variant={variant}
              eager
            >
              {action?.hotspot && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Show where to act"
                    className="absolute inset-0 cursor-default"
                    onClick={miss}
                  />
                  {/* The panel beside the picture has the same button, with words. */}
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`hotspot hotspot-live ${pointed || missed ? "hotspot-shown" : ""} ${missed ? "hotspot-flash" : ""}`}
                    style={placeOf(action.hotspot)}
                    onClick={onDone}
                  />
                </>
              )}
            </Screen>
          </span>
        </div>
      </div>
      <div className="overflow-y-auto border-line bg-sheet px-5 py-5 max-lg:max-h-[34dvh] max-lg:border-t lg:border-l lg:px-6">
        <div aria-live="polite">
          <p className="text-quiet text-sm tabular-nums">
            Screen {number} of {flow.steps.length}
          </p>
          <h3 className="mt-0.5 font-semibold text-xl">{sentence(step.name)}</h3>
        </div>
        {number === 1 && flow.entry && (
          <p className="mt-2 text-quiet">
            Starts at: <span className="text-ink">{flow.entry}</span>
          </p>
        )}
        {step.note && <p className="mt-3 text-quiet">{step.note}</p>}
        {step.problem && (
          <p className="mt-4 rounded-lg bg-mark-soft px-3 py-2 text-mark-ink text-sm">
            <strong className="font-medium">Known issue:</strong> {step.problem.text}
          </p>
        )}
        <section
          aria-label={last ? "The end" : "Action"}
          className="mt-6 border-line border-t pt-5"
        >
          <h4 className="mb-2.5 text-quiet text-sm">{last ? "How it ends" : "Action"}</h4>
          {action ? (
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-lg border border-line bg-well px-3.5 py-3 text-left font-medium hover:border-edge active:bg-raised"
              onClick={onDone}
              onPointerEnter={() => setPointed(true)}
              onPointerLeave={() => setPointed(false)}
              onFocus={() => setPointed(true)}
              onBlur={() => setPointed(false)}
            >
              <ActionIcon type={action.type} />
              <span className="min-w-0 flex-1">{action.text}</span>
              <span className="text-quiet">
                <NextIcon />
              </span>
            </button>
          ) : (
            <p>
              {last
                ? (flow.outcome ?? "This is the last screen.")
                : "None. The next screen comes by itself."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

/** True for a moment after each call: long enough to see, too short to be in the way. */
function useMoment(milliseconds: number): [on: boolean, start: () => void] {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (count === 0) return;
    const timer = setTimeout(() => setCount(0), milliseconds);
    return () => clearTimeout(timer);
  }, [count, milliseconds]);
  return [count > 0, () => setCount(count + 1)];
}

function Progress({
  steps,
  number,
  onMove,
}: {
  steps: readonly Step[];
  number: number;
  onMove: (number: number) => void;
}) {
  return (
    <ol aria-label="Screens" className="flex min-w-0 flex-1 justify-center">
      {steps.map((step, at) => {
        const reached = at < number;
        const colour = step.problem ? "bg-mark" : reached ? "bg-ink" : "bg-edge";
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a step's name can repeat, its place can't
          <li key={at} className="min-w-2 max-w-14 flex-1">
            <button
              type="button"
              aria-label={`${at + 1}. ${sentence(step.name)}${step.problem ? ", known issue" : ""}`}
              aria-current={at + 1 === number ? "step" : undefined}
              title={sentence(step.name)}
              className="group flex h-8 w-full items-center px-0.5"
              onClick={() => onMove(at + 1)}
            >
              <span
                className={`block w-full rounded-full group-hover:h-2 ${at + 1 === number ? "h-2" : "h-1"} ${colour} ${reached ? "" : "opacity-50"}`}
              />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
