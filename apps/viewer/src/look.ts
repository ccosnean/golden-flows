import type { Index } from "@goldenflows/core";
import { readRemembered, writeRemembered } from "./remembered.ts";
import { closest } from "./variants.ts";

/** Which size and theme someone looks at, until they pick another. An address that names one goes first. */
const keyOf = ({ project }: Pick<Index, "project">): string => `look:${project.id}`;

export const rememberLook = (index: Index, variant: string): void =>
  writeRemembered(keyOf(index), variant);

/** What was picked last, or `given`: in the closest of the variants there are. */
export function lookIn(index: Index, recorded: readonly string[], given?: string): string {
  const picked = given ?? readRemembered(keyOf(index), "string", index.defaultVariant);
  if (recorded.includes(picked)) return picked;
  const { variants, defaultVariant } = index;
  // First the default one, which wins when others are as close.
  const all = [...recorded].sort(
    (a, b) => Number(b === defaultVariant) - Number(a === defaultVariant),
  );
  return closest(index, all, (variants[picked] ?? variants[defaultVariant])?.options) ?? "";
}
