import { type JudgedFlow, type Reduction, type Report, reductionText } from "@golden-flows/core";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { human, plural } from "../format.ts";
import { judgementTitles } from "../report.ts";
import { Chip } from "./chips.tsx";

const looks = {
  unexpected: "fault",
  undeclared: "mark",
  expected: "good",
  new: "good",
  unstable: "plain",
} as const;

export const JudgementChip = ({ judgement }: Pick<JudgedFlow, "judgement">) => (
  <Chip look={looks[judgement]}>{judgementTitles[judgement]}</Chip>
);

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-well px-1.5 py-0.5 text-[13px]">{children}</code>
);

/** What a pull request said it would change, and everything about it that isn't a flow that changed. */
export function ReportSummary({ report }: { report: Report }) {
  const { scope, flows, reduced, unchanged, blind } = report;
  const isLess = reduced.length > 0 || flows.some(({ status }) => status === "removed");
  return (
    <div className="mt-4 grid max-w-5xl gap-x-10 gap-y-5 rounded-xl bg-sheet p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section aria-label="Meant to change">
        <h2 className="mb-2 font-semibold">Meant to change</h2>
        {scope === undefined && (
          <p className="text-quiet text-sm">
            Its description doesn’t say, so nothing here is called expected.
          </p>
        )}
        {scope?.patterns.length === 0 && <p>Nothing</p>}
        <ul className="space-y-1.5">
          {scope?.patterns.map(({ pattern, reason }) => (
            <li key={pattern}>
              <Code>{pattern}</Code>{" "}
              {scope.widened.includes(pattern) && <Chip look="mark">Added later</Chip>}
              {reason && <span className="block text-quiet text-sm">{reason}</span>}
            </li>
          ))}
        </ul>
        {scope?.late && (
          <p className="mt-2 text-quiet text-sm">
            It said so only after a recording had shown what changed.
          </p>
        )}
        {scope?.unread && (
          <p className="mt-2 text-fault text-sm">
            Could not be read: {scope.unread.map((text) => `“${text}”`).join(", ")}
          </p>
        )}
      </section>
      <div className="space-y-5">
        {reduced.length > 0 && (
          <Part title="Checked less than before" count={reduced.length} fault>
            {reduced.map((reduction) => (
              <li key={JSON.stringify(reduction)}>
                <ReductionText reduction={reduction} named />
              </li>
            ))}
          </Part>
        )}
        {unchanged.length > 0 && (
          <Part title="Said to change, but no screen shows it" count={unchanged.length}>
            {unchanged.map((pattern) => (
              <li key={pattern}>
                <Code>{pattern}</Code>
              </li>
            ))}
          </Part>
        )}
        {blind.length > 0 && (
          <Part title="Screen code changed, and no flow shows a difference" count={blind.length}>
            {blind.map((file) => (
              <li key={file} className="break-all">
                <Code>{file}</Code>
              </li>
            ))}
          </Part>
        )}
        {!isLess && (
          <p className="text-quiet text-sm">Everything that was checked before still is.</p>
        )}
      </div>
    </div>
  );
}

/** Lines shown before the rest is folded away. */
const FIRST = 6;

function Part({
  title,
  count,
  fault = false,
  children,
}: {
  title: string;
  count: number;
  fault?: boolean;
  children: ReactNode[];
}) {
  return (
    <section aria-label={title}>
      <h2 className={`mb-1.5 font-semibold ${fault ? "text-fault" : ""}`}>
        {title} <span className="font-normal text-quiet tabular-nums">{count}</span>
      </h2>
      <ul className="space-y-1.5 text-sm">{children.slice(0, FIRST)}</ul>
      {children.length > FIRST && (
        <details className="mt-1.5 text-sm">
          <summary className="w-fit rounded text-quiet">
            {plural(children.length - FIRST, "more line")}
          </summary>
          <ul className="mt-1.5 space-y-1.5">{children.slice(FIRST)}</ul>
        </details>
      )}
    </section>
  );
}

function ReductionText({ reduction, named }: { reduction: Reduction; named: boolean }) {
  const { what, flow, title, step, variants = [], file, detail } = reduction;
  const [feature = "", name = ""] = flow?.split("/") ?? [];
  const text = reductionText(reduction);
  return (
    <>
      {named && flow !== undefined && (
        <>
          <Link
            to="/{-$line}/flow/$feature/$name"
            params={{ feature, name }}
            className="font-medium underline decoration-edge underline-offset-3 hover:decoration-ink"
          >
            {title ?? flow}
          </Link>{" "}
        </>
      )}
      {file !== undefined && (
        <>
          <Code>{file}</Code>{" "}
        </>
      )}
      {named ? text : text.charAt(0).toUpperCase() + text.slice(1)}
      {step !== undefined && `: “${human(step)}”`}
      {what === "variant_removed" && ` ${variants.join(", ")}`}
      {detail && <span className="text-quiet"> ({detail})</span>}
    </>
  );
}

/** What the report says about one flow. */
export function FlowReport({ report, id }: { report: Report; id: string }) {
  const flow = report.flows.find((one) => one.id === id);
  const reduced = report.reduced.filter((one) => one.flow === id);
  if (flow === undefined && reduced.length === 0) return null;
  return (
    <div className="mt-2 max-w-prose space-y-1">
      {flow && (
        <p className="flex flex-wrap items-center gap-2">
          <JudgementChip judgement={flow.judgement} />
          {flow.reason && <span>{flow.reason}</span>}
        </p>
      )}
      {reduced.map((reduction) => (
        <p key={JSON.stringify(reduction)} className="text-fault text-sm">
          <ReductionText reduction={reduction} named={false} />
        </p>
      ))}
    </div>
  );
}
