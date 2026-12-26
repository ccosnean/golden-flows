import { setTimeout as wait } from "node:timers/promises";
import { StoreError } from "./store.ts";

/** Tries of one request, when the other side is busy or the line breaks. */
const TRIES = 5;
/** Tries of an update, when others write the same file. */
const UPDATES = 20;
const TIMEOUT_MS = 60_000;

export interface Message {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly url: string;
  readonly body?: Uint8Array;
  readonly type?: string;
  /** Answers that aren't a problem, besides the good ones. */
  readonly expected?: readonly number[];
}

export interface Sender {
  /** What a problem is about: the address of the store. */
  readonly address: string;
  readonly token: () => Promise<string>;
  /** How long to wait before the second try. It doubles each time. */
  readonly pauseMs?: number | undefined;
  /** What an answer means, for a person. */
  readonly explain: (response: Response) => Promise<string | undefined>;
}

/** Sends something until there is an answer that counts. */
export async function send(
  { address, token, pauseMs = 500, explain }: Sender,
  { method, url, body, type, expected = [] }: Message,
): Promise<Response> {
  let problem = "";
  for (let time = 0; time < TRIES; time++) {
    if (time > 0) await wait(pauseMs * 2 ** (time - 1) * (1 + Math.random()));
    const authorization = `Bearer ${await token()}`;
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: authorization,
          ...(type !== undefined && { "Content-Type": type }),
        },
        ...(body !== undefined && { body: body as Uint8Array<ArrayBuffer> }),
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      problem = `it can't be reached: ${reason(error)}`;
      continue;
    }
    if (response.ok || expected.includes(response.status)) return response;
    const { status } = response;
    problem = (await explain(response)) ?? `it answered ${status}.`;
    // Nobody reads it, and it keeps the connection busy.
    await response.body?.cancel().catch(() => {});
    if (status !== 408 && status !== 429 && status < 500) break;
  }
  throw new StoreError(`${address}: ${problem}`);
}

/** Writes a file that others may write too: `write` says whether it still was the one expected. */
export async function updateInTurns(
  what: string,
  pauseMs: number | undefined,
  {
    version,
    make,
    write,
  }: {
    readonly version: () => Promise<string>;
    readonly make: () => Promise<Uint8Array | undefined>;
    readonly write: (content: Uint8Array, version: string) => Promise<boolean>;
  },
): Promise<void> {
  for (let time = 0; time < UPDATES; time++) {
    const before = await version();
    const content = await make();
    if (content === undefined) return;
    if (await write(content, before)) return;
    // Not all at the same moment again.
    await wait(Math.random() * (pauseMs ?? 500) * (time + 1));
  }
  throw new StoreError(`${what} keeps changing. Try again.`);
}

const types: Record<string, string> = {
  json: "application/json",
  png: "image/png",
  webp: "image/webp",
};

export const typeOf = (path: string): string =>
  types[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream";

function reason(error: unknown): string {
  const { message, cause } = error as Error;
  return cause instanceof Error ? `${message} (${cause.message})` : message;
}
