import type { Index, Option } from "@golden-flows/core";
import { sentence } from "./format.ts";

export interface Choice {
  readonly id: string;
  readonly title: string;
  /** The variant that picking it shows, when the flow has one. */
  readonly variant?: string;
  /** What picking it changes on other axes, because the flow isn't recorded in both. */
  readonly instead?: string;
}

/** One axis as someone looking at a flow sees it. */
export interface AxisChoices {
  readonly id: string;
  readonly title: string;
  readonly chosen: string | undefined;
  /** The size of the screen, when this axis is what sets it. */
  readonly size?: string;
  readonly choices: readonly Choice[];
}

type Variants = Index["variants"];

const titleOf = ({ id, title }: Pick<Option, "id" | "title">): string =>
  title ?? sentence(id.replaceAll("-", "_"));

/** What can be picked for a flow that is recorded in `recorded`, while it shows `shown`. */
export function axisChoices(
  index: Pick<Index, "axes" | "variants">,
  recorded: readonly string[],
  shown: string,
): AxisChoices[] {
  const axes = (index.axes ?? []).filter((axis) => axis.options.length > 1);
  const current = index.variants[shown];
  return axes.map((axis) => ({
    id: axis.id,
    title: titleOf(axis),
    chosen: current?.options?.[axis.id],
    ...(current &&
      axis.options[0]?.width !== undefined && { size: `${current.width} × ${current.height}` }),
    choices: axis.options.map((option) => {
      const variant = nearest(index.variants, recorded, shown, axis.id, option.id);
      if (variant === undefined) return { id: option.id, title: titleOf(option) };
      const others = axes.filter(
        ({ id }) =>
          id !== axis.id && index.variants[variant]?.options?.[id] !== current?.options?.[id],
      );
      const instead = others
        .map(({ id, options }) => {
          const other = options.find((one) => one.id === index.variants[variant]?.options?.[id]);
          return other && titleOf(other);
        })
        .join(", ");
      return { id: option.id, title: titleOf(option), variant, ...(instead && { instead }) };
    }),
  }));
}

/** The recorded variant with this option that differs least from the one shown. */
function nearest(
  variants: Variants,
  recorded: readonly string[],
  shown: string,
  axis: string,
  option: string,
): string | undefined {
  const current = variants[shown]?.options ?? {};
  let best: { variant: string; same: number } | undefined;
  for (const variant of recorded) {
    const options = variants[variant]?.options ?? {};
    if (options[axis] !== option) continue;
    const same = Object.keys(current).filter((id) => options[id] === current[id]).length;
    if (best === undefined || same > best.same) best = { variant, same };
  }
  return best?.variant;
}

/** The variant after the one shown on an axis, starting again after the last. */
export function nextOn({ choices, chosen }: AxisChoices): string | undefined {
  const at = choices.findIndex(({ id }) => id === chosen);
  return [...choices.slice(at + 1), ...choices.slice(0, Math.max(at, 0))].find(
    (choice) => choice.variant !== undefined,
  )?.variant;
}

/** `Tablet, Dark`: a variant as people call it. */
export function variantTitle(index: Pick<Index, "axes" | "variants">, variant: string): string {
  const options = index.variants[variant]?.options ?? {};
  const titles = (index.axes ?? []).flatMap((axis) => {
    const option = axis.options.find(({ id }) => id === options[axis.id]);
    return option === undefined || axis.options.length < 2 ? [] : [titleOf(option)];
  });
  // A project that names no axes only has the names of its variants.
  return titles.join(", ") || sentence(variant.replaceAll("-", "_"));
}
