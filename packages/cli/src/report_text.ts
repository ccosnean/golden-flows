import type { Config, JudgedFlow, Reduction, Report } from "@goldenflows/core";
import { pullLine, reductionText } from "@goldenflows/core";
import { count } from "./publish.ts";

// Open pull requests have these, so they keep their name.
const START = "<!-- golden-flows:start -->";
const END = "<!-- golden-flows:end -->";
/** GitHub cuts long descriptions off, and nobody reads more. The site has all of them. */
const MOST = 40;
/** Flows that are only named. */
const SOME = 5;

/** What matters most, in one line. */
export function headline(report: Report): string {
  const { flows, reduced, blind } = report;
  const judged = (judgement: JudgedFlow["judgement"]): number =>
    flows.filter((flow) => flow.judgement === judgement).length;
  const added = judged("new");
  const unstable = judged("unstable");
  const parts = [
    judged("unexpected") > 0 && `${count(judged("unexpected"), "flow")} changed unexpectedly`,
    judged("undeclared") > 0 && `${count(judged("undeclared"), "flow")} changed`,
    judged("expected") > 0 && `${count(judged("expected"), "flow")} changed as expected`,
    added > 0 && `${count(added, "flow")} added`,
    reduced.length > 0 && `${count(reduced.length, "thing")} checked less than before`,
  ].filter((part) => part !== false);
  if (parts.length > 0) return parts.join(", ");
  if (unstable > 0) return `No flow changed, apart from ${count(unstable, "unstable one")}`;
  return blind.length > 0 ? "No flow changed, although screen code did" : "No flow changed";
}

/** How a report is written: for a page, or for a terminal. */
interface Style {
  readonly text: (text: string) => string;
  readonly code: (text: string) => string;
  readonly bold: (text: string) => string;
  /** The title of a flow, as a link when there is a place to look at it. */
  readonly title: (title: string, address: string) => string;
}

interface Section {
  readonly title: string;
  readonly lines: readonly string[];
  /** How many flows or things it is about. */
  readonly size: number;
  readonly about?: string;
  /** It can wait: closed on a page. */
  readonly folded?: boolean;
}

/** Everything a report says, worst first. */
function sectionsOf(report: Report, style: Style): Section[] {
  const { flows, reduced, scope, unchanged, blind } = report;
  const of = (judgement: JudgedFlow["judgement"]): string[] =>
    flows
      .filter((flow) => flow.judgement === judgement && flow.sameAs === undefined)
      .map((flow) => {
        const others = flows.filter(({ sameAs }) => sameAs === flow.id).map(({ id }) => id);
        const more = others.length > SOME ? ` and ${others.length - SOME} more` : "";
        const names = others.slice(0, SOME).map(style.code).join(", ");
        const line = flowLine(flow, style);
        return others.length === 0 ? line : `${line}. The same change is in ${names}${more}`;
      });
  const said = scope?.patterns.map(({ pattern }) => style.code(pattern)).join(", ") || "nothing";
  const all: (Omit<Section, "size"> & { readonly judged?: JudgedFlow["judgement"] })[] = [
    {
      title: "Not expected",
      judged: "unexpected",
      lines: of("unexpected"),
      about: `Only ${said} was meant to change.`,
    },
    { title: "Checked less than before", lines: reduced.map((one) => reductionLine(one, style)) },
    {
      title: "Changed, not declared",
      judged: "undeclared",
      lines: of("undeclared"),
      about: "Nobody said which flows may change, so nothing here is called expected.",
    },
    { title: "Said to change, but no screen shows it", lines: unchanged.map(style.code) },
    { title: "Changed as expected", judged: "expected", lines: of("expected"), folded: true },
    { title: "New", judged: "new", lines: of("new"), folded: true },
    {
      title: "Unstable",
      judged: "unstable",
      lines: of("unstable"),
      about: "These also differ when nothing changed. Give them fixed data, or cover the part.",
      folded: true,
    },
    {
      title: "Screen code changed, and no flow shows a difference",
      lines: blind.map(style.code),
      about: "Either nothing visible changed, or no flow goes there.",
      folded: true,
    },
  ];
  return all
    .filter(({ lines }) => lines.length > 0)
    .map(({ judged, ...section }) => ({
      ...section,
      // A line can stand for several flows.
      size:
        judged === undefined
          ? section.lines.length
          : flows.filter(({ judgement }) => judgement === judged).length,
    }));
}

/** What is odd about what was said. */
function scopeNotes({ scope }: Report, { code, bold }: Style): string[] {
  if (scope === undefined) return [];
  const list = (texts: readonly string[]): string => texts.map(code).join(", ");
  return [
    scope.widened.length > 0 &&
      `${bold("The scope was widened")} after it was first given: ${list(scope.widened)}.`,
    scope.late && "The scope was given only after a recording had shown what changed.",
    scope.unread && `These lines of the scope could not be read: ${list(scope.unread)}.`,
  ].filter((note) => typeof note === "string");
}

/** The report for the description of a pull request. */
export function reportText(report: Report, { site }: Pick<Config, "site">): string {
  const line = site && report.pull && `${site.replace(/\/*$/, "/")}#/${pullLine(report.pull)}`;
  const style: Style = {
    text: plain,
    code: (text) => `\`${text.replaceAll(/[`\s]+/g, " ")}\``,
    bold: (text) => `**${text}**`,
    title: (title, address) =>
      line ? `[${plain(title)}](${line}/flow/${address})` : `**${plain(title)}**`,
  };
  const nothing = report.flows.length === 0 && report.reduced.length === 0;
  return [
    START,
    `### Flows: ${headline(report)}`,
    line && !nothing ? `**[Look at them, before and after](${line}/changes)**` : "",
    ...scopeNotes(report, style),
    ...sectionsOf(report, style).map(({ title, about, lines, folded, size }) => {
      const list = shortened(lines, "- ");
      const body = about === undefined ? list : `${about}\n\n${list}`;
      return folded
        ? `<details><summary>${title} (${size})</summary>\n\n${body}\n\n</details>`
        : `#### ${title} (${size})\n\n${body}`;
    }),
    `<sub>Recorded at ${report.commit.slice(0, 7)}. This report blocks nothing.</sub>`,
    END,
  ]
    .filter((part) => part !== "")
    .join("\n\n");
}

/** In the place of the report of a commit without a single recorded flow. */
export const failedText = (run: string): string =>
  [
    START,
    "### Flows: nothing could be recorded",
    `So nobody knows what this changes. [See why](${run})`,
    END,
  ].join("\n\n");

/** The report for a terminal. */
export function reportLines(report: Report): string {
  const same = (text: string): string => text.replaceAll(/\s+/g, " ");
  const style: Style = {
    text: same,
    code: same,
    bold: same,
    title: (title, address) => `${same(title)}, ${address.split("?")[0]}`,
  };
  return [
    `${headline(report)}.`,
    ...scopeNotes(report, style),
    ...sectionsOf(report, style).map(({ title, about, lines, size }) =>
      [`${title} (${size})`, ...(about ? [`  ${about}`] : []), shortened(lines, "  - ")].join("\n"),
    ),
  ].join("\n\n");
}

function shortened(lines: readonly string[], before: string): string {
  const more = lines.length - MOST;
  return [...lines.slice(0, MOST), ...(more > 0 ? [`and ${more} more`] : [])]
    .map((line) => before + line)
    .join("\n");
}

/** A description without the report that was written into it. */
export function withoutReport(description: string): string {
  const start = description.indexOf(START);
  const end = description.indexOf(END, start);
  if (start < 0 || end < 0) return description;
  const around = [
    description.slice(0, start).trimEnd(),
    description.slice(end + END.length).trim(),
  ];
  return around.filter((part) => part !== "").join("\n\n");
}

/** A description with this report in the place of the one before, or at its end. */
export function intoDescription(description: string, text: string): string {
  const start = description.indexOf(START);
  const end = description.indexOf(END, start);
  if (start < 0 || end < 0) return `${description.trimEnd()}\n\n${text}`.trimStart();
  return description.slice(0, start) + text + description.slice(end + END.length);
}

function flowLine(flow: JudgedFlow, { title: linked, text, bold, code }: Style): string {
  const { id, title, status, steps, reason, variants } = flow;
  const { screen, action, added, removed } = steps;
  const what =
    status === "changed"
      ? [
          screen > 0 && `${count(screen, "screen")} changed`,
          added > 0 && count(added, "new screen"),
          removed > 0 && `${count(removed, "screen")} removed`,
          action > 0 && `${count(action, "action")} changed`,
        ]
          .filter((part) => part !== false)
          .join(", ") || "its title or start changed"
      : status === "removed"
        ? bold("removed")
        : count(added, "screen");
  const where = variants.length > 1 ? `, in ${variants.length} variants` : "";
  const name = linked(title, `${id}${status === "changed" ? "?compare=side" : ""}`);
  // On a page the title is a link, so the address has to be said as well.
  const address = name.includes(id) && !name.startsWith("[") ? "" : ` ${code(id)}`;
  return `${name}${address}: ${what}${where}${reason ? `. ${text(reason)}` : ""}`;
}

function reductionLine(reduction: Reduction, { text, code, bold }: Style): string {
  const { what, flow, title, step, variants, file, detail } = reduction;
  const subject =
    flow !== undefined
      ? `${bold(text(title ?? flow))} ${code(flow)} `
      : file !== undefined
        ? `${code(file)} `
        : "";
  const where = [
    ...(step ? [code(step)] : []),
    ...(what === "variant_removed" ? (variants ?? []).map(code) : []),
  ];
  const said = reductionText(reduction);
  return `${subject}${said}${where.length > 0 ? `: ${where.join(", ")}` : ""}${detail ? ` (${text(detail)})` : ""}`;
}

/** Text from a recording, which must not turn into a link, a mention or anything else. */
const plain = (text: string): string =>
  text
    .replaceAll(/\s+/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll("@", "&#64;")
    .replaceAll("#", "&#35;")
    .replaceAll(/[\\`*_[\]|~]/g, "\\$&")
    .replaceAll("://", ":&#47;&#47;")
    .replaceAll(/www\./gi, "www&#46;");
