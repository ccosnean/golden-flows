import type { Reduction } from "./judge.ts";

/** What is checked less than before, after the name of the flow or file it is about. */
const reductionTexts: Record<Reduction["what"], string> = {
  flow_removed: "is not recorded anymore",
  variant_removed: "is not recorded anymore in some variants",
  step_removed: "a screen is not recorded anymore",
  not_run: "was not recorded this time, so nobody knows whether it changed",
  mask_added: "a part of a screen is covered now",
  problem_removed: "a known issue was taken back, and the screen looks the same",
  renderer_changed: "Another renderer drew the pictures, so they could not be compared",
  file_edited: "decides what is recorded, and was edited",
};

/** The same, for a reduction that may be about no flow in particular. */
export function reductionText({ what, flow }: Reduction): string {
  if (flow === undefined && what === "variant_removed") return "No flow is recorded anymore in";
  if (flow === undefined && what === "not_run") return "Not every flow ran to its end";
  return reductionTexts[what];
}
