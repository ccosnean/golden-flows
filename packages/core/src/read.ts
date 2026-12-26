import type { Build } from "./generated/build.ts";
import type { Bundle } from "./generated/bundle.ts";
import type { Config } from "./generated/config.ts";
import type { Flow } from "./generated/flow.ts";
import type { History } from "./generated/history.ts";
import type { Index } from "./generated/index.ts";
import type { Projects } from "./generated/projects.ts";
import type { Pulls } from "./generated/pulls.ts";
import type { Ref } from "./generated/ref.ts";
import type { Report } from "./generated/report.ts";
import {
  buildSchema,
  bundleSchema,
  configSchema,
  flowSchema,
  historySchema,
  indexSchema,
  projectsSchema,
  pullsSchema,
  refSchema,
  reportSchema,
  searchSchema,
  unstableSchema,
} from "./generated/schemas.ts";
import type { Search } from "./generated/search.ts";
import type { Unstable } from "./generated/unstable.ts";
import {
  buildProblems,
  bundleProblems,
  flowProblems,
  historyProblems,
  indexProblems,
  projectsProblems,
  pullsProblems,
  reportProblems,
} from "./rules.ts";
import { isObject, type Problem, type Schema, schemaProblems } from "./schema.ts";
import { FORMAT_VERSION, flowVersion, upgradeFlow } from "./upgrade.ts";

/** A document that follows the format, or everything that is wrong with it. */
export type Read<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problems: readonly Problem[] };

/**
 * Reads a `flow.json` of this version of the format or an older one. `feature` is where the file
 * was found, for a flow from before the file said it.
 */
export function readFlow(document: unknown, options: { feature?: string } = {}): Read<Flow> {
  if (!isObject(document)) return read(document, flowSchema, flowProblems);
  const version = flowVersion(document);
  if (version === undefined) return unknownVersion(document["schema"]);
  const current = version === FORMAT_VERSION ? document : upgradeFlow(document, options.feature);
  return read(current, flowSchema, flowProblems);
}

export function readBundle(document: unknown): Read<Bundle> {
  return readCurrent(document, bundleSchema, bundleProblems);
}

export function readBuild(document: unknown): Read<Build> {
  return readCurrent(document, buildSchema, buildProblems);
}

export function readRef(document: unknown): Read<Ref> {
  return readCurrent<Ref>(document, refSchema, () => []);
}

export function readIndex(document: unknown): Read<Index> {
  return readCurrent(document, indexSchema, indexProblems);
}

export function readHistory(document: unknown): Read<History> {
  return readCurrent(document, historySchema, historyProblems);
}

export function readSearch(document: unknown): Read<Search> {
  return readCurrent<Search>(document, searchSchema, () => []);
}

export function readPulls(document: unknown): Read<Pulls> {
  return readCurrent(document, pullsSchema, pullsProblems);
}

export function readProjects(document: unknown): Read<Projects> {
  return readCurrent(document, projectsSchema, projectsProblems);
}

export function readReport(document: unknown): Read<Report> {
  return readCurrent(document, reportSchema, reportProblems);
}

export function readUnstable(document: unknown): Read<Unstable> {
  return readCurrent<Unstable>(document, unstableSchema, () => []);
}

/** A project's `golden-flows.json`. People write it, so it has no version. */
export function readConfig(document: unknown): Read<Config> {
  return read<Config>(document, configSchema, () => []);
}

function readCurrent<T>(
  document: unknown,
  schema: Schema,
  rules: (value: T) => Problem[],
): Read<T> {
  if (isObject(document) && document["schema"] !== FORMAT_VERSION) {
    return unknownVersion(document["schema"]);
  }
  return read(document, schema, rules);
}

function read<T>(document: unknown, schema: Schema, rules: (value: T) => Problem[]): Read<T> {
  const problems = schemaProblems(document, schema);
  if (problems.length > 0) return { ok: false, problems };
  // The generated types come from the same schema the document was just checked against.
  const value = document as T;
  const broken = rules(value);
  return broken.length > 0 ? { ok: false, problems: broken } : { ok: true, value };
}

function unknownVersion(version: unknown): Read<never> {
  const message =
    version === undefined
      ? "is missing, so this is not a Golden Flows document"
      : typeof version === "number" && version > FORMAT_VERSION
        ? `is ${version}, and this version of Golden Flows reads up to ${FORMAT_VERSION}: upgrade it`
        : `${JSON.stringify(version)} is not a version of the format`;
  return { ok: false, problems: [{ path: "$.schema", message }] };
}
