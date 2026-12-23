import { describe, expect, it } from "vitest";
import * as schemas from "../src/generated/schemas.ts";
import { formatProblem, type Schema, schemaProblems } from "../src/schema.ts";

const messages = (value: unknown, schema: Schema): string[] =>
  schemaProblems(value, schema).map(formatProblem);

describe("schemaProblems", () => {
  it("names every problem, not only the first", () => {
    const schema: Schema = {
      type: "object",
      required: ["a", "b"],
      properties: { a: { type: "integer" }, c: { type: "string", minLength: 1 } },
    };
    expect(messages({ a: 1.5, c: "" }, schema)).toEqual([
      "$: b is missing",
      "$.a: must be an integer",
      "$.c: must not be empty",
    ]);
  });

  it("checks lists for their size", () => {
    const schema: Schema = { type: "array", maxItems: 1, items: { type: "number" } };
    expect(messages([1, Number.NaN], schema)).toEqual([
      "$: can have at most 1",
      "$[1]: must be a number",
    ]);
  });

  it("does not take a field from the object prototype for a known one", () => {
    const schema: Schema = { type: "object", properties: {}, additionalProperties: false };
    const document = JSON.parse('{"__proto__": 1, "constructor": 2}') as unknown;
    expect(messages(document, schema)).toEqual([
      "$.__proto__: is not part of the format",
      "$.constructor: is not part of the format",
    ]);
  });

  it("says so when a schema points at a definition it doesn't have", () => {
    const schema: Schema = { $id: "broken", $ref: "#/$defs/toString", $defs: {} };
    expect(() => schemaProblems({}, schema)).toThrow("The schema broken has no #/$defs/toString");
  });
});

describe("the schemas", () => {
  const supported = new Set([
    ...["$schema", "$id", "title", "description", "$defs", "$ref", "const", "enum", "type"],
    ...["minLength", "pattern", "minimum", "maximum", "items", "minItems", "maxItems"],
    ...["uniqueItems", "required", "properties", "propertyNames", "additionalProperties"],
    "minProperties",
  ]);

  const unsupported = (schema: Schema): string[] => [
    ...Object.keys(schema).filter((key) => !supported.has(key)),
    ...[
      ...Object.values(schema.$defs ?? {}),
      ...Object.values(schema.properties ?? {}),
      ...(schema.items ? [schema.items] : []),
      ...(schema.propertyNames ? [schema.propertyNames] : []),
      ...(typeof schema.additionalProperties === "object" ? [schema.additionalProperties] : []),
    ].flatMap(unsupported),
  ];

  it.each(Object.entries(schemas))("%s uses only keywords that are checked", (_, schema) => {
    expect(unsupported(schema)).toEqual([]);
  });
});
