import type { FlowDifference, FlowSummary } from "@golden-flows/core";
import type { ReactNode } from "react";
import { labelOf, valuesOf } from "../filters.ts";

const looks = {
  plain: "bg-well text-quiet",
  fault: "bg-fault-soft text-fault",
  mark: "bg-mark-soft text-mark-ink",
  good: "bg-good-soft text-good",
  outline: "text-ink ring-1 ring-line ring-inset",
} as const;

export function Chip({
  look = "plain",
  children,
}: {
  look?: keyof typeof looks;
  children: ReactNode;
}) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-[13px] leading-5 ${looks[look]}`}>
      {children}
    </span>
  );
}

/** What a pull request or a version did to a flow. */
export function StatusChip({ status }: { status: FlowDifference["status"] }) {
  const { look, text } = statuses[status];
  return <Chip look={look}>{text}</Chip>;
}

const statuses = {
  new: { look: "good", text: "New" },
  changed: { look: "mark", text: "Changed" },
  removed: { look: "fault", text: "Removed" },
} as const;

/** What kind of flow it is and what it is based on. */
export function FlowChips({
  flow,
  status,
}: {
  flow: FlowSummary;
  status?: FlowDifference["status"] | undefined;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {flow.removed ? <Chip look="fault">Removed</Chip> : status && <StatusChip status={status} />}
      <Chip look={flow.kind === "unhappy" ? "fault" : "plain"}>{labelOf("kind", flow.kind)}</Chip>
      {valuesOf.issue(flow).length > 0 && <Chip look="mark">Known issue</Chip>}
      {valuesOf.condition(flow).map((value) => (
        <Chip key={value} look="outline">
          {value}
        </Chip>
      ))}
      {valuesOf.flag(flow).map((value) => (
        <Chip key={value} look="outline">
          <span className="font-mono text-xs">{value}</span>
        </Chip>
      ))}
      {valuesOf.tag(flow).map((value) => (
        <Chip key={value}>{labelOf("tag", value)}</Chip>
      ))}
    </span>
  );
}
