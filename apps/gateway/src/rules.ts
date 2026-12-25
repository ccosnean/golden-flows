// Who may see the flows, as rules that an owner writes: `robin@example.com` is one person, and
// `*@example.com` everyone with an address there. In front of the @, a * stands for any text.

export interface Rule {
  readonly text: string;
  /** It is about whoever has such an address, not about one person. */
  readonly isWide: boolean;
  matches(email: string): boolean;
}

/** One @, and after it a whole domain: a * there would let in domains nobody thought of. */
const valid = /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** The rule that is written as `text`, or undefined when it isn't one. */
export function readRule(text: string): Rule | undefined {
  const rule = text.trim().toLowerCase();
  if (!valid.test(rule)) return undefined;
  const parts = rule.split("*").map((part) => part.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&"));
  const pattern = new RegExp(`^${parts.join("[^@]*")}$`);
  return {
    text: rule,
    isWide: parts.length > 1,
    matches: (email) => pattern.test(email.toLowerCase()),
  };
}
