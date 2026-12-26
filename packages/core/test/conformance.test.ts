import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import {
  type Read,
  readBuild,
  readBundle,
  readConfig,
  readFlow,
  readHistory,
  readIndex,
  readProjects,
  readPulls,
  readRef,
  readReport,
  readSearch,
  readUnstable,
} from "../src/index.ts";
import { type Schema, schemaProblems } from "../src/schema.ts";
import { recordings, samples, schemaFile } from "./samples.ts";

const readers: Record<string, (document: unknown) => Read<unknown>> = {
  flow: readFlow,
  bundle: readBundle,
  build: readBuild,
  ref: readRef,
  index: readIndex,
  history: readHistory,
  projects: readProjects,
  pulls: readPulls,
  report: readReport,
  search: readSearch,
  unstable: readUnstable,
  config: readConfig,
};

describe.each(Object.entries(readers))("%s samples", (format, read) => {
  it.each(samples(format, "valid"))("accepts $file", ({ document }) => {
    expect(read(document)).toEqual({ ok: true, value: document });
  });

  it.each(samples(format, "invalid"))("refuses $file", ({ document, problems }) => {
    expect(read(document)).toEqual({ ok: false, problems });
  });

  // Our validator covers a part of JSON Schema. A standard one has to agree on every sample.
  it("agrees with Ajv", () => {
    const schema = schemaFile(format);
    const standard = new Ajv2020({ strictTypes: false }).compile(schema);
    for (const { file, document } of [...samples(format, "valid"), ...samples(format, "invalid")]) {
      const ours = schemaProblems(document, schema as Schema).length === 0;
      expect(ours, file).toBe(standard(document));
    }
  });
});

describe("old flows", () => {
  it.each(samples("flow", "old"))("upgrades $file", ({ document, feature, upgraded }) => {
    const options = feature === undefined ? {} : { feature };
    expect(readFlow(document, options)).toEqual({ ok: true, value: upgraded });
  });
});

describe("recording samples", () => {
  const flows = recordings().filter(({ expected }) => expected.flow !== undefined);

  it("has some that record a flow", () => expect(flows).not.toHaveLength(0));

  it.each(flows)("$file expects a valid flow", ({ expected }) => {
    expect(readFlow(expected.flow)).toEqual({ ok: true, value: expected.flow });
  });
});
