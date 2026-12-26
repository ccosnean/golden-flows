// Who may see which project. A rule is a document in `access`, and its name is the rule. Without the
// field `projects` it is about all of them. An owner is a document in `owners`, by address: they see
// everything, and only they change settings.
import type { Document, Documents } from "./documents.ts";
import { type Rule, readRule } from "./rules.ts";

export const RULES = "access";
export const OWNERS = "owners";
/** Whether a company manages the account of someone, from when they last signed in. */
export const PEOPLE = "people";

export interface Allowed extends Rule {
  /** The projects it is about. Undefined is every one, also those to come. */
  readonly projects?: readonly string[];
}

export interface Access {
  readonly rules: readonly Allowed[];
  readonly owners: ReadonlySet<string>;
}

export async function readAccess(documents: Documents): Promise<Access> {
  const [rules, owners] = await Promise.all([documents.list(RULES), documents.list(OWNERS)]);
  return {
    rules: rules.flatMap((one) => {
      const rule = allowedOf(one);
      if (rule === undefined) {
        console.warn(
          `"${one.id}" in ${RULES} is not a rule and lets nobody in. Write robin@example.com or *@example.com.`,
        );
      }
      return rule ?? [];
    }),
    owners: new Set(owners.map(({ id }) => id.trim().toLowerCase())),
  };
}

export function allowedOf({ id, fields }: Document): Allowed | undefined {
  const rule = readRule(id);
  if (rule === undefined || !("projects" in fields)) return rule;
  const { projects } = fields;
  // Anything that isn't a list of projects is about none.
  return { ...rule, projects: Array.isArray(projects) ? projects : [] };
}

/** Someone with a confirmed address, and what they may do. */
export class Person {
  readonly email: string;
  readonly isOwner: boolean;
  readonly #rules: readonly Allowed[];
  readonly #isManaged: () => Promise<boolean>;

  constructor(email: string, { rules, owners }: Access, isManaged: () => Promise<boolean>) {
    this.email = email.toLowerCase();
    this.isOwner = owners.has(this.email);
    this.#rules = rules.filter((rule) => rule.matches(this.email));
    this.#isManaged = isManaged;
  }

  /** Whether any rule is about them, whatever keeps their account. */
  get isKnown(): boolean {
    return this.isOwner || this.#rules.length > 0;
  }

  /** Whether they may see anything at all. */
  mayEnter(): Promise<boolean> {
    return this.#allowedBy(this.#rules);
  }

  maySee(project: string): Promise<boolean> {
    return this.#allowedBy(
      this.#rules.filter(({ projects }) => projects === undefined || projects.includes(project)),
    );
  }

  async #allowedBy(rules: readonly Allowed[]): Promise<boolean> {
    if (this.isOwner || rules.some((rule) => !rule.isWide)) return true;
    // Anyone can make a Google account with an address of a company.
    return rules.length > 0 && this.#isManaged();
  }
}
