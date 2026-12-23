import type { FlowChange, StepChange } from "@golden-flows/core";
import { plural } from "../format.ts";

const fields = { title: "title", entry: "start", outcome: "outcome" } as const;

/** `2 screens changed, 1 new`: what is different, in one line. */
export function summaryOfChange(change: FlowChange): string {
  const count = (status: StepChange["status"]): number =>
    change.steps.filter((step) => step.status === status).length;
  const parts = [
    count("screen") > 0 && `${plural(count("screen"), "screen")} changed`,
    count("added") > 0 && `${plural(count("added"), "new screen")}`,
    count("removed") > 0 && `${plural(count("removed"), "screen")} removed`,
    count("action") > 0 && `${plural(count("action"), "action")} changed`,
    count("notes") > 0 && `${plural(count("notes"), "note")} changed`,
    change.fields.length > 0 &&
      `${change.fields.map((field) => fields[field]).join(" and ")} changed`,
  ].filter((part) => part !== false);
  return parts.length === 0 ? "Nothing changed" : parts.join(", ");
}

export const stepStatuses: Record<StepChange["status"], string> = {
  added: "New screen",
  removed: "Removed",
  screen: "Changed",
  action: "New action",
  notes: "New notes",
  same: "No change",
};
