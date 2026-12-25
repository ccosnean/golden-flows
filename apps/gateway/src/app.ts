import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { contentType, isForever, isReadable, viewerHeaders } from "@golden-flows/core";
import type { Rule } from "./rules.ts";

// Every rule about who gets a file, and which. It knows nothing of Firebase: `firebase.ts` connects
// the two, and another host needs only another one of those.

/** Firebase Hosting hands only a cookie with this name on to a function. */
export const SESSION_COOKIE = "__session";
export const SESSION_MS = 12 * 60 * 60 * 1000;
/** A sign-in is exchanged for a session right away. An older token was kept by someone. */
const FRESH_MS = 5 * 60 * 1000;
/** Compressing less than this isn't worth it. */
const SMALL = 1024;

/** What a token says about who signed in. */
export interface Identity {
  readonly email?: string | undefined;
  readonly email_verified?: boolean | undefined;
  /** When they signed in, in seconds. */
  readonly auth_time?: number;
  readonly firebase?: {
    readonly sign_in_provider?: string;
    /** The accounts behind it, by who keeps them: `google.com`. */
    readonly identities?: Readonly<Record<string, unknown>>;
  };
}

/** What Google's own token says. `hd` is there when a Google Workspace manages the account. */
export interface GoogleAccount {
  readonly sub?: unknown;
  readonly email?: unknown;
  readonly hd?: unknown;
}

export interface Auth {
  verifyIdToken(token: string): Promise<Identity>;
  createSessionCookie(token: string, options: { expiresIn: number }): Promise<string>;
  verifySessionCookie(cookie: string): Promise<Identity>;
}

export interface Gateway {
  readonly auth: Auth;
  /** Checks a token that Google itself made, and says what is in it. */
  readonly google: (token: string) => Promise<GoogleAccount>;
  /** Who gets in, as it is now. When it fails, nobody does. */
  readonly rules: () => Promise<readonly Rule[]>;
  /** A file of the bucket, or undefined when there is none. */
  readonly read: (path: string) => Promise<Uint8Array | undefined>;
  /** The projects in the bucket. */
  readonly projects: () => Promise<readonly string[]>;
  /** A file of the viewer. */
  readonly viewer: (path: string) => Promise<Uint8Array | undefined>;
  /** What anybody may load, to sign in: `page.html`, and what that needs. */
  readonly login: (path: string) => Promise<Uint8Array | undefined>;
  /** What the sign-in page has to reach. */
  readonly loginPolicy: string;
}

const project = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function createGateway(gateway: Gateway): (request: Request) => Promise<Response> {
  /** The rules that let someone in. */
  async function rulesFor({ email, email_verified }: Identity): Promise<readonly Rule[]> {
    if (email === undefined || email_verified !== true) return [];
    return (await gateway.rules()).filter((rule) => rule.matches(email));
  }

  /**
   * Whether the company that has the address also manages the account. Anyone can make a Google account
   * with an address from elsewhere, and it stays verified when they have lost that address.
   */
  async function isManaged(who: Identity, token: unknown): Promise<boolean> {
    if (typeof token !== "string") return false;
    const google = await gateway.google(token).catch(() => undefined);
    const accounts = who.firebase?.identities?.["google.com"];
    return (
      typeof google?.hd === "string" &&
      google.hd !== "" &&
      String(google.email).toLowerCase() === who.email?.toLowerCase() &&
      Array.isArray(accounts) &&
      accounts.includes(google.sub)
    );
  }

  async function signIn(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => undefined)) as
      | { idToken?: unknown; googleToken?: unknown }
      | undefined;
    const token = body?.idToken;
    if (typeof token !== "string" || token === "") return problem(400, "There is no token.");
    const who = await gateway.auth.verifyIdToken(token).catch(() => undefined);
    if (who === undefined) return problem(401, "The sign-in isn't valid. Try again.");
    const rules = who.firebase?.sign_in_provider === "google.com" ? await rulesFor(who) : [];
    if (rules.length === 0) return problem(403, "This account may not see the flows.");
    if (rules.every((rule) => rule.isWide) && !(await isManaged(who, body?.googleToken))) {
      return problem(
        403,
        "No Google Workspace manages this account, so it needs a rule with its whole address. " +
          "Ask whoever runs this site.",
      );
    }
    if (Date.now() - (who.auth_time ?? 0) * 1000 > FRESH_MS) {
      return problem(401, "The sign-in is too old. Try again.");
    }
    const cookie = await gateway.auth.createSessionCookie(token, { expiresIn: SESSION_MS });
    return answer(204, null, { "Set-Cookie": sessionCookie(cookie, SESSION_MS / 1000) });
  }

  async function isSignedIn(request: Request): Promise<boolean> {
    const cookie = cookieOf(request.headers.get("Cookie") ?? "");
    if (cookie === undefined) return false;
    const who = await gateway.auth.verifySessionCookie(cookie).catch(() => undefined);
    // Asked every time: who is taken off the rules is out, whatever their session says.
    return who !== undefined && (await rulesFor(who)).length > 0;
  }

  /** What someone sees who isn't signed in, at any address. It comes back there afterwards. */
  async function askToSignIn(request: Request): Promise<Response> {
    if (!(request.headers.get("Accept") ?? "").includes("text/html")) {
      return problem(401, "Sign in first.");
    }
    return answer(401, await gateway.login("page.html"), {
      "Content-Type": contentType("page.html"),
      "Content-Security-Policy": gateway.loginPolicy,
    });
  }

  return async (request) => {
    const path = pathOf(request.url);
    if (path === undefined) return problem(400, "This is not an address.");
    if (path === "_auth/session") {
      if (request.method !== "POST") return problem(405, "Only POST.", { Allow: "POST" });
      return signIn(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return problem(405, "This only reads.", { Allow: "GET, HEAD" });
    }
    if (path === "_auth/logout") {
      return answer(303, null, { Location: "/", "Set-Cookie": sessionCookie("", 0) });
    }
    if (path === "_auth/login.js" || path === "_auth/login.css") {
      const file = path.slice("_auth/".length);
      return found(request, file, await gateway.login(file));
    }
    if (!(await isSignedIn(request))) return askToSignIn(request);
    if (path === "") return front(await gateway.projects());

    const [id = "", ...rest] = path.split("/");
    if (!project.test(id)) return problem(404, "Not found.");
    // Everything the viewer asks for is next to its page, so its address ends with a slash.
    if (rest.length === 0) return answer(308, null, { Location: `/${id}/` });
    const inside = rest.join("/");
    if (inside.startsWith("data/")) {
      const wanted = inside.slice("data/".length);
      const content = isReadable(wanted) ? await gateway.read(`${id}/${wanted}`) : undefined;
      return found(request, wanted, content);
    }
    const file = inside === "" ? "index.html" : inside;
    return found(request, file, await gateway.viewer(file));
  };
}

/** The first page: the project, or a list when there are several. */
function front(projects: readonly string[]): Response {
  const [only] = projects;
  if (only !== undefined && projects.length === 1) {
    return answer(303, null, { Location: `/${only}/` });
  }
  const list =
    only === undefined
      ? "<p>Nothing has been published yet.</p>"
      : `<ul>${projects.map((id) => `<li><a href="/${id}/">${id}</a></li>`).join("")}</ul>`;
  const page =
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Golden Flows</title><link rel="stylesheet" href="/_auth/login.css">' +
    `<main><h1>Golden Flows</h1>${list}</main></html>`;
  return answer(200, page, { ...viewerHeaders, "Content-Type": contentType("page.html") });
}

async function found(
  request: Request,
  path: string,
  content: Uint8Array | undefined,
): Promise<Response> {
  if (content === undefined) return problem(404, "Not found.");
  const tag = `"${createHash("sha256").update(content).digest("base64url")}"`;
  const headers = {
    ...viewerHeaders,
    "Content-Type": contentType(path),
    "Cache-Control": isForever(path) ? "private, max-age=31536000, immutable" : "private, no-cache",
    ETag: tag,
    Vary: "Accept-Encoding, Cookie",
  };
  // A server in between that compresses marks the tag as weak.
  if (request.headers.get("If-None-Match")?.replace(/^W\//, "") === tag) {
    return answer(304, null, headers);
  }
  const compresses =
    content.length >= SMALL &&
    !headers["Content-Type"].startsWith("image/") &&
    /\bgzip\b/.test(request.headers.get("Accept-Encoding") ?? "");
  const body = compresses ? await promisify(gzip)(content) : content;
  return answer(200, request.method === "HEAD" ? null : body, {
    ...headers,
    ...(compresses && { "Content-Encoding": "gzip" }),
  });
}

function answer(
  status: number,
  body: string | Uint8Array | null | undefined,
  headers: Record<string, string>,
): Response {
  return new Response((body ?? null) as string | Uint8Array<ArrayBuffer> | null, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      ...headers,
    },
  });
}

/** The viewer shows `error` as it is. */
const problem = (status: number, error: string, headers: Record<string, string> = {}): Response =>
  answer(status, JSON.stringify({ error }), {
    "Content-Type": contentType("problem.json"),
    ...headers,
  });

/** The path without the first slash, or undefined when it isn't one that can lead to a file. */
function pathOf(url: string): string | undefined {
  try {
    const path = decodeURIComponent(new URL(url).pathname).slice(1);
    // The parts of an address were resolved already, so what is left was hidden in it.
    const climbs = path.split("/").some((part) => part === "." || part === "..");
    return climbs || /[\\\0]/.test(path) ? undefined : path;
  } catch {
    return undefined;
  }
}

function cookieOf(header: string): string | undefined {
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim() || undefined;
  }
  return undefined;
}

const sessionCookie = (value: string, seconds: number): string =>
  `${SESSION_COOKIE}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Lax`;
