// The query part of an address. A list is the same key several times (tag=pin&tag=otp), so a value
// can have any character in it and a link stays readable.

export type Query = Record<string, string | string[] | undefined>;

export function parseQuery(text: string): Query {
  const query: Query = {};
  for (const [key, value] of new URLSearchParams(text)) {
    const known = query[key];
    query[key] = known === undefined ? value : [known, value].flat();
  }
  return query;
}

export function writeQuery(query: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const one of [value].flat()) {
      if (typeof one === "string" && one !== "") params.append(key, one);
    }
  }
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
}

export const listOf = (value: unknown): string[] =>
  [value].flat().filter((one): one is string => typeof one === "string" && one !== "");

export const textOf = (value: unknown): string => listOf(value)[0] ?? "";
