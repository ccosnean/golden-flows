import { type Rule, readRule } from "./rules.ts";

/** The collection with a document for each rule. The name of the document is the rule. */
export const COLLECTION = "access";

export interface Firestore {
  readonly project: string;
  readonly token: () => Promise<string>;
  /** Another server than Google's, for tests: `http://127.0.0.1:5408`. */
  readonly server?: string;
}

/**
 * The rules as they are now. It asks for them itself, because Firebase's library for Firestore makes
 * the function start seconds later, for one question.
 */
export async function readRules({ project, token, server }: Firestore): Promise<Rule[]> {
  const place = `projects/${project}/databases/(default)/documents/${COLLECTION}`;
  const rules: Rule[] = [];
  let next: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: "300", ...(next && { pageToken: next }) });
    const response = await fetch(
      `${server ?? "https://firestore.googleapis.com"}/v1/${place}?${query}`,
      {
        headers: { Authorization: `Bearer ${await token()}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      throw new Error(
        `Firestore answered ${response.status} when asked who may sign in, so nobody can. Is there a ` +
          `database called (default), and may the function read it (roles/datastore.viewer)?`,
      );
    }
    const page = (await response.json()) as {
      documents?: { name: string }[];
      nextPageToken?: string;
    };
    for (const { name } of page.documents ?? []) {
      const text = name.slice(name.lastIndexOf("/") + 1);
      const rule = readRule(text);
      if (rule !== undefined) rules.push(rule);
      else {
        console.warn(
          `"${text}" in ${COLLECTION} is not a rule and lets nobody in. Write robin@example.com or *@example.com.`,
        );
      }
    }
    next = page.nextPageToken;
  } while (next);
  return rules;
}
