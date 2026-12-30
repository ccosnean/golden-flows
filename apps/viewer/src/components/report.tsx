import { type JudgedFlow, type Reduction, type Report, reductionText } from "@goldenflows/core";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { human, plural } from "../format.ts";
import { type ExpectedGroup, expectedOf, judgementTitles, notesOf } from "../report.ts";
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

/**
 * What the report knows apart from the flows that changed. The pictures are what the page is for, so
 * this is one line until someone opens it, and that line says whether there is something to look at.
 */
export function ReportSummary({ report }: { report: Report }) {
  const { scope, flows, reduced, unchanged, blind } = report;
  const lost = reduced.filter(({ what }) => what !== "file_edited");
  const edited = reduced.flatMap(({ what, file }) =>
    what === "file_edited" && file !== undefined ? [file] : [],
  );
  const isLess = reduced.length > 0 || flows.some(({ status }) => status === "removed");
  const notes = notesOf(report);
  return (
    <details className="mt-4 max-w-5xl rounded-xl bg-sheet text-sm">
      <summary className="rounded-xl px-4 py-2.5">
        <span className="font-medium">Details</span>
        {notes.length > 0 && <span className="text-quiet"> · {notes.join(" · ")}</span>}
      </summary>
      <div className="space-y-6 px-4 pt-2 pb-5">
        {lost.length > 0 && (
          <Part
            title="No longer checked"
            count={lost.length}
            about="The screenshots showed this before, and now it is gone or couldn’t be compared. A problem there would go unnoticed. Was it meant?"
          >
            {lost.map((reduction) => (
              <li key={JSON.stringify(reduction)}>
                <ReductionText reduction={reduction} named />
              </li>
            ))}
          </Part>
        )}
        {edited.length > 0 && (
          <Part
            title="Recording setup edited"
            count={edited.length}
            about="These files decide what the screenshots show, so an edit here can hide or cause a difference."
          >
            {edited.map(codeLine)}
          </Part>
        )}
        {unchanged.length > 0 && (
          <Part
            title="Expected to change, but looks the same"
            count={unchanged.length}
            about="The author listed these, and no screenshot is different."
          >
            {unchanged.map(codeLine)}
          </Part>
        )}
        {blind.length > 0 && (
          <Part
            title="Screen code edited, but nothing looks different"
            count={blind.length}
            about="Fine when only the code was tidied up. Otherwise no flow shows this screen."
          >
            {blind.map(codeLine)}
          </Part>
        )}
        <Expected scope={scope} />
        {!isLess && <p className="text-quiet">Everything that was checked before still is.</p>}
      </div>
    </details>
  );
}

const codeLine = (text: string) => (
  <li key={text} className="break-all">
    <Code>{text}</Code>
  </li>
);

/** What the author said would change, each reason once. */
function Expected({ scope }: { scope: Report["scope"] | undefined }) {
  const { first, later } = expectedOf(scope);
  return (
    <section aria-label="What the author expected to change">
      <h2 className="font-semibold">What the author expected to change</h2>
      {scope === undefined ? (
        <p className="text-quiet">
          The description of the pull request doesn’t say, so no change is marked as expected.
        </p>
      ) : (
        <p className="text-quiet">
          From the description of the pull request. Any other change is marked “Not expected”.
          {scope.late && " It was written only after the first screenshots were taken."}
        </p>
      )}
      {scope?.patterns.length === 0 && <p className="mt-2">Nothing</p>}
      <Reasons groups={first} />
      {later.length > 0 && (
        <>
          <h3 className="mt-4 font-medium">Added to the description afterwards</h3>
          <p className="text-quiet">
            The author didn’t list these at first. Check that they were really meant.
          </p>
          <Reasons groups={later} />
        </>
      )}
      {scope?.unread && (
        <p className="mt-2 text-fault">
          Could not be read: {scope.unread.map((text) => `“${text}”`).join(", ")}
        </p>
      )}
    </section>
  );
}

function Reasons({ groups }: { groups: readonly ExpectedGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <ul className="mt-2 space-y-2.5">
      {groups.map(({ reason, patterns }) => (
        <li key={reason ?? ""}>
          {reason ?? "No reason given"}
          <span className="mt-1 flex flex-wrap gap-1.5 break-all">
            {patterns.map((pattern) => (
              <Code key={pattern}>{pattern}</Code>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Lines shown before the rest is folded away. */
const FIRST = 6;

function Part({
  title,
  count,
  about,
  children,
}: {
  title: string;
  count: number;
  /** What it means for whoever reads it. */
  about: string;
  children: ReactNode[];
}) {
  return (
    <section aria-label={title}>
      <h2 className="font-semibold">
        {title} <span className="font-normal text-quiet tabular-nums">{count}</span>
      </h2>
      <p className="text-quiet">{about}</p>
      <ul className="mt-2 space-y-1.5">{children.slice(0, FIRST)}</ul>
      {children.length > FIRST && (
        <details className="mt-1.5">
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
