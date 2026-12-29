import type { Index, Option } from "@goldenflows/core";
import { sentence } from "./format.ts";

export interface Choice {
  readonly id: string;
  readonly title: string;
  /** The variant that picking it shows, when there is one. */
  readonly variant?: string;
  /** What is shown on other axes, that the flow isn't recorded in together with this. */
  readonly notWith?: string;
  /** What picking it changes on other axes. Only for what can't be reached in another way. */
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

/**
 * What can be picked for a flow that is recorded in `recorded`, while it shows `shown`. Picking on one axis
 * leaves the others as they are.
 */
export function axisChoices(
  index: Pick<Index, "axes" | "variants">,
  recorded: readonly string[],
  shown: string,
): AxisChoices[] {
  const axes = (index.axes ?? []).filter((axis) => axis.options.length > 1);
  const current = index.variants[shown];
  const near = reachable(index.variants, recorded, shown);
  return axes.map((axis) => ({
    id: axis.id,
    title: titleOf(axis),
    chosen: current?.options?.[axis.id],
    ...(current &&
      axis.options[0]?.width !== undefined && { size: `${current.width} × ${current.height}` }),
    choices: axis.options.map((option) => {
      const choice = { id: option.id, title: titleOf(option) };
      const has = (variant: string): boolean =>
        index.variants[variant]?.options?.[axis.id] === option.id;
      const wanted = { ...current?.options, [axis.id]: option.id };
      const variant = closest(index, recorded.filter(has), wanted);
      if (variant === undefined) return choice;
      const others = axes.filter(
        ({ id }) =>
          id !== axis.id && index.variants[variant]?.options?.[id] !== current?.options?.[id],
      );
      if (current === undefined || others.length === 0) return { ...choice, variant };
      const titles = (from: Options): string =>
        others
          .map(({ id, options }) => options.find((one) => one.id === from?.[id]))
          .map((one) => one && titleOf(one))
          .filter((title) => title !== undefined)
          .join(", ");
      return near.some(has)
        ? { ...choice, notWith: titles(current.options) }
        : { ...choice, variant, instead: titles(index.variants[variant]?.options) };
    }),
  }));
}

type Options = Variants[string]["options"];

/** How many axes two variants differ on. */
const apart = (a: Options = {}, b: Options = {}): number =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((id) => a[id] !== b[id]).length;

/** The recorded variants that someone gets to by changing one axis at a time. */
function reachable(variants: Variants, recorded: readonly string[], shown: string): string[] {
  const found = [shown];
  for (const at of found) {
    for (const next of recorded) {
      if (found.includes(next)) continue;
      if (apart(variants[at]?.options, variants[next]?.options) === 1) found.push(next);
    }
  }
  return found;
}

/** The recorded variant that is most like the wanted one. */
export function closest(
  { variants }: Pick<Index, "variants">,
  recorded: readonly string[],
  wanted: Options,
): string | undefined {
  let best: { readonly variant: string; readonly apart: number } | undefined;
  for (const variant of recorded) {
    const distance = apart(variants[variant]?.options, wanted);
    if (best === undefined || distance < best.apart) best = { variant, apart: distance };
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
