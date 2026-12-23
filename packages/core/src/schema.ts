/**
 * The part of JSON Schema that `spec/schema` uses. Kept small on purpose: the same check runs in the
 * CLI, in CI and in the browser, and names every problem the same way.
 */
export interface Schema {
  readonly $schema?: string;
  readonly $id?: string;
  readonly title?: string;
  readonly description?: string;
  readonly $defs?: Readonly<Record<string, Schema>>;
  readonly $ref?: string;
  readonly const?: string | number | boolean;
  readonly enum?: readonly string[];
  readonly type?: SchemaType | readonly SchemaType[];
  readonly minLength?: number;
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly items?: Schema;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly uniqueItems?: boolean;
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly propertyNames?: Schema;
  readonly additionalProperties?: boolean | Schema;
  readonly minProperties?: number;
}

export type SchemaType = "object" | "array" | "string" | "boolean" | "integer" | "number";

/** One thing that is wrong with a document. */
export interface Problem {
  /** Where it is, from the document's root: `$.steps[0].name`. */
  readonly path: string;
  readonly message: string;
}

/** `$.steps[0].name: must not be empty` */
export function formatProblem(problem: Problem): string {
  return `${problem.path}: ${problem.message}`;
}

/** What is wrong with `value` according to `schema`. Empty when it fits. */
export function schemaProblems(value: unknown, schema: Schema): Problem[] {
  const problems: Problem[] = [];
  check(value, schema, { root: schema, path: "$", problems });
  return problems;
}

interface Context {
  readonly root: Schema;
  readonly path: string;
  readonly problems: Problem[];
}

function check(value: unknown, schema: Schema, context: Context): void {
  const report = (message: string): void => {
    context.problems.push({ path: context.path, message });
  };

  if (schema.$ref !== undefined) {
    check(value, definition(schema.$ref, context.root), context);
    return;
  }
  if (schema.const !== undefined && value !== schema.const) {
    report(`must be ${JSON.stringify(schema.const)}`);
    return;
  }
  if (schema.enum !== undefined && !schema.enum.some((allowed) => allowed === value)) {
    report(`must be one of ${schema.enum.join(", ")}`);
    return;
  }
  if (schema.type !== undefined) {
    const types = typeof schema.type === "string" ? [schema.type] : schema.type;
    if (!types.some((type) => isType(value, type))) {
      report(`must be ${types.map(withArticle).join(" or ")}`);
      return;
    }
  }

  if (typeof value === "string") checkString(value, schema, report);
  else if (typeof value === "number") checkNumber(value, schema, report);
  else if (Array.isArray(value)) checkArray(value, schema, context, report);
  else if (isObject(value)) checkObject(value, schema, context, report);
}

type Report = (message: string) => void;

function checkString(value: string, schema: Schema, report: Report): void {
  if (schema.minLength !== undefined && value.length < schema.minLength) {
    report("must not be empty");
  } else if (schema.pattern !== undefined && !patternOf(schema.pattern).test(value)) {
    report(`must match ${schema.pattern}`);
  }
}

function checkNumber(value: number, schema: Schema, report: Report): void {
  if (schema.minimum !== undefined && value < schema.minimum) {
    report(`must be at least ${schema.minimum}`);
  }
  if (schema.maximum !== undefined && value > schema.maximum) {
    report(`must be at most ${schema.maximum}`);
  }
}

function checkArray(
  value: readonly unknown[],
  schema: Schema,
  context: Context,
  report: Report,
): void {
  if (schema.minItems !== undefined && value.length < schema.minItems) {
    report(`needs at least ${schema.minItems}`);
  }
  if (schema.maxItems !== undefined && value.length > schema.maxItems) {
    report(`can have at most ${schema.maxItems}`);
  }
  // Only lists of plain values are declared unique, so comparing them directly is enough.
  if (schema.uniqueItems === true && new Set(value).size < value.length) {
    report("must not have the same value twice");
  }
  if (schema.items !== undefined) {
    for (const [index, item] of value.entries()) {
      check(item, schema.items, { ...context, path: `${context.path}[${index}]` });
    }
  }
}

function checkObject(
  value: Readonly<Record<string, unknown>>,
  schema: Schema,
  context: Context,
  report: Report,
): void {
  const keys = Object.keys(value);
  if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
    report(`needs at least ${schema.minProperties}`);
  }
  for (const key of schema.required ?? []) {
    if (!Object.hasOwn(value, key)) report(`${key} is missing`);
  }
  for (const key of keys) {
    const inside = { ...context, path: `${context.path}${fieldPath(key)}` };
    if (schema.propertyNames !== undefined) check(key, schema.propertyNames, inside);
    const known = ownValue(schema.properties, key);
    if (known !== undefined) check(value[key], known, inside);
    else if (typeof schema.additionalProperties === "object") {
      check(value[key], schema.additionalProperties, inside);
    } else if (schema.additionalProperties === false) {
      context.problems.push({ path: inside.path, message: "is not part of the format" });
    }
  }
}

function definition(ref: string, root: Schema): Schema {
  const found = ownValue(root.$defs, ref.replace("#/$defs/", ""));
  if (found === undefined) throw new Error(`The schema ${root.$id} has no ${ref}`);
  return found;
}

function ownValue(
  record: Readonly<Record<string, Schema>> | undefined,
  key: string,
): Schema | undefined {
  return record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;
}

/** `.name`, or `["cart/checkout"]` when the name has other characters. */
function fieldPath(key: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

const patterns = new Map<string, RegExp>();

function patternOf(source: string): RegExp {
  const known = patterns.get(source);
  if (known !== undefined) return known;
  const pattern = new RegExp(source, "u");
  patterns.set(source, pattern);
  return pattern;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isType(value: unknown, type: SchemaType): boolean {
  switch (type) {
    case "object":
      return isObject(value);
    case "array":
      return Array.isArray(value);
    case "integer":
      return Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "string":
    case "boolean":
      return typeof value === type;
  }
}

function withArticle(type: SchemaType): string {
  return `${/^[aeiou]/.test(type) ? "an" : "a"} ${type}`;
}
