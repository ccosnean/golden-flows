import { splitAt } from "../search.ts";

/** Text with what was searched for highlighted. */
export function Marked({ text, terms }: { text: string; terms: readonly string[] }) {
  return splitAt(text, terms).map((part, index) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text have no other name
    index % 2 === 1 ? <mark key={index}>{part}</mark> : part,
  );
}
