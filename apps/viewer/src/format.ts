/** `payment_declined` → `payment declined` */
export const human = (name: string): string => name.replaceAll("_", " ");

/** `payment_declined` → `Payment declined` */
export function sentence(name: string): string {
  const text = human(name);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const plural = (count: number, word: string): string =>
  `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const dateOf = (iso: string): string => day.format(new Date(iso));

export const flagText = (value: boolean | string): string =>
  value === true ? "on" : value === false ? "off" : value;
