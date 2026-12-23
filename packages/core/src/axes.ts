import type { Axis, Option, Variant } from "./generated/bundle.ts";
import type { Problem } from "./schema.ts";

const settings = ["width", "height", "density", "theme", "locale", "browser"] as const;
type Setting = (typeof settings)[number];

const settingsOf = (option: Option | undefined): Setting[] =>
  settings.filter((setting) => option?.[setting] !== undefined);

interface WithAxes {
  readonly axes?: readonly Axis[];
  readonly variants: Readonly<Record<string, Variant>>;
}

/**
 * Whether variants are what they are called. An option says once what it sets, and each variant that
 * has it must have been recorded that way, so "Tablet" is the same screen everywhere.
 */
export function axisProblems({ axes = [], variants }: WithAxes): Problem[] {
  const problems: Problem[] = [];
  const known = new Map<string, Map<string, Option>>();
  const setBy = new Map<Setting, string>();
  for (const [at, axis] of axes.entries()) {
    const path = `$.axes[${at}]`;
    if (known.has(axis.id)) {
      problems.push({ path: `${path}.id`, message: `"${axis.id}" is there twice` });
      continue;
    }
    const sets = settingsOf(axis.options[0]);
    for (const setting of sets) {
      const other = setBy.get(setting);
      if (other === undefined) setBy.set(setting, axis.id);
      else problems.push({ path, message: `sets ${setting}, as the axis "${other}" does` });
    }
    const options = new Map<string, Option>();
    for (const [position, option] of axis.options.entries()) {
      const inside = `${path}.options[${position}]`;
      if (options.has(option.id)) {
        problems.push({ path: `${inside}.id`, message: `"${option.id}" is there twice` });
        continue;
      }
      options.set(option.id, option);
      if (settingsOf(option).join() !== sets.join()) {
        const wanted = sets.join(", ") || "nothing";
        problems.push({
          path: inside,
          message: `must set the same as the first option: ${wanted}`,
        });
      }
    }
    known.set(axis.id, options);
  }
  // With axes that are wrong, every variant would be too.
  return problems.length > 0 ? problems : variantProblems(variants, known, setBy);
}

function variantProblems(
  variants: WithAxes["variants"],
  axes: ReadonlyMap<string, ReadonlyMap<string, Option>>,
  setBy: ReadonlyMap<Setting, string>,
): Problem[] {
  const problems: Problem[] = [];
  const combinations = new Map<string, string>();
  const [first, reference] = Object.entries(variants)[0] ?? [];
  for (const [name, variant] of Object.entries(variants)) {
    const path = `$.variants[${JSON.stringify(name)}]`;
    const chosen = new Map(Object.entries(variant.options ?? {}));
    for (const axis of chosen.keys()) {
      if (!axes.has(axis)) {
        problems.push({ path: `${path}.options`, message: `"${axis}" is not one of the axes` });
      }
    }
    for (const [axis, options] of axes) {
      const id = chosen.get(axis);
      const option = options.get(id ?? "");
      if (option === undefined) {
        const message =
          id === undefined
            ? `has none for the axis "${axis}"`
            : `"${id}" is not an option of the axis "${axis}"`;
        problems.push({ path: `${path}.options`, message });
      }
      for (const setting of settingsOf(option)) {
        if (variant[setting] !== option?.[setting]) {
          const is = variant[setting] === undefined ? "is missing" : `is ${variant[setting]}`;
          problems.push({
            path: `${path}.${setting}`,
            message: `${is}, but the option "${id}" sets ${option?.[setting]}`,
          });
        }
      }
    }
    for (const setting of settings) {
      if (!setBy.has(setting) && variant[setting] !== reference?.[setting]) {
        problems.push({
          path: `${path}.${setting}`,
          message: `is not the same as in "${first}", and no axis sets it`,
        });
      }
    }
    const combination = JSON.stringify([...axes.keys()].map((axis) => chosen.get(axis)));
    const same = combinations.get(combination);
    if (same === undefined) combinations.set(combination, name);
    else {
      problems.push({
        path,
        message: `has the same options as "${same}": an axis has to tell them apart`,
      });
    }
  }
  return problems;
}
