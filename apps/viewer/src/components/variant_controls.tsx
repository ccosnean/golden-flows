import type { Shortcut } from "../shortcuts.ts";
import { type AxisChoices, type Choice, nextOn } from "../variants.ts";
import { Key } from "./key.tsx";
import { Segments } from "./segments.tsx";

interface Props {
  readonly axes: readonly AxisChoices[];
  readonly onPick: (variant: string) => void;
}

/** `1` changes the first axis, `2` the second. */
export function variantShortcuts({ axes, onPick }: Props): Shortcut[] {
  return axes.slice(0, 9).map((axis, at) => ({
    keys: [`${at + 1}`],
    does: `${axis.title}: the next one`,
    run: () => {
      const next = nextOn(axis);
      if (next !== undefined) onPick(next);
    },
  }));
}

/** One segmented control for each way the flow is recorded in. */
export function VariantControls({ axes, onPick, inline = false }: Props & { inline?: boolean }) {
  return axes.map((axis, at) => (
    <Axis key={axis.id} axis={axis} number={at + 1} onPick={onPick} inline={inline} />
  ));
}

interface AxisProps extends Pick<Props, "onPick"> {
  readonly axis: AxisChoices;
  readonly number: number;
  readonly inline: boolean;
}

function Axis({ axis, number, onPick, inline }: AxisProps) {
  const apart = axis.choices.filter(({ notWith }) => notWith !== undefined);
  const why = ({ title, notWith }: Choice): string =>
    `${title} isn't recorded together with ${notWith}`;
  const control = (
    <Segments
      label={axis.title}
      inline={inline}
      heading={
        <>
          {!inline && axis.title}
          {!inline && axis.size && <span className="tabular-nums">{axis.size}</span>}
          {number < 10 && (
            <span className={inline ? "" : "ml-auto"}>
              <Key name={`${number}`} />
            </span>
          )}
        </>
      }
      chosen={axis.chosen}
      segments={axis.choices.map((choice) => ({
        id: choice.id,
        title: choice.title,
        disabled: choice.variant === undefined,
        hint:
          choice.notWith !== undefined
            ? why(choice)
            : choice.variant === undefined
              ? `This flow isn't recorded in ${choice.title}`
              : choice.instead && `Shows ${choice.instead}: it isn't recorded in both`,
      }))}
      onPick={(id) => {
        const variant = axis.choices.find((choice) => choice.id === id)?.variant;
        if (variant !== undefined) onPick(variant);
      }}
    />
  );
  if (inline || apart.length === 0) return control;
  return (
    <div className="flex flex-col gap-1.5">
      {control}
      {apart.map((choice) => (
        <p key={choice.id} className="text-quiet text-xs">
          {why(choice)}.
        </p>
      ))}
    </div>
  );
}
