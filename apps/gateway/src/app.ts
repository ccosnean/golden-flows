import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import {
  contentType,
  isForever,
  isReadable,
  type Listed,
  type Projects,
  paths,
  viewerHeaders,
} from "@golden-flows/core";
import { PEOPLE, Person, readAccess } from "./access.ts";
import { answerApi, type Files } from "./api.ts";
import type { Documents } from "./documents.ts";
import { homePage, missingPage, settingsPage } from "./pages.ts";
import { isProject, listProjects } from "./projects.ts";
import { remember } from "./remember.ts";
import { createSessions, UNUSED_DAYS } from "./sessions.ts";
import { answerSettings, createProject, PROJECTS } from "./settings_api.ts";

// Every rule about who gets a file, and which. It knows nothing of Firebase: `firebase.ts` connects
// the two, and another host needs only another one of those.

/** Firebase Hosting hands only a cookie with this name on to a function. */
export const SESSION_COOKIE = "__session";
/** A sign-in is exchanged for a session right away. An older token was kept by someone. */
const FRESH_MS = 5 * 60 * 1000;
/** Compressing less than this isn't worth it. */
const SMALL = 1024;

/** An account of someone. */
export interface Account {
  readonly uid: string;
  readonly email?: string | undefined;
  readonly email_verified?: boolean | undefined;
}

/** What a token says about who signed in. */
export interface Identity extends Account {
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
  /** The account as it is now. Undefined when it is disabled or gone. */
  account(uid: string): Promise<Account | undefined>;
}

export interface Gateway {
  readonly auth: Auth;
  /** Checks a token that Google itself made, and says what is in it. */
  readonly google: (token: string) => Promise<GoogleAccount>;
  /** Who may see what, and the keys. When it can't be reached, nobody gets in. */
  readonly documents: Documents;
  /** The flows of every project. */
  readonly files: Files & {
    /** The projects that have some. */
    folders(): Promise<readonly string[]>;
  };
  /** How long who may see what, and what there is, are kept in memory. */
  readonly keepMs: number;
  /** What the site is called. */
  readonly title: string;
  /** A file of the viewer. */
  readonly viewer: (path: string) => Promise<Uint8Array | undefined>;
  /** What anybody may load, to sign in: `page.html`, and what that needs. */
  readonly login: (path: string) => Promise<Uint8Array | undefined>;
  /** What the sign-in page has to reach. */
  readonly loginPolicy: string;
}

export function createGateway(gateway: Gateway): (request: Request) => Promise<Response> {
  const { documents, files, keepMs } = gateway;
  const access = remember(keepMs, () => readAccess(documents));
  const contents = remember(keepMs, async () =>
    listProjects(await files.folders(), (path) => files.read(path)),
  );
  const sessions = createSessions(documents, keepMs, (uid) => gateway.auth.account(uid));
  const managed = new Map<string, ReturnType<typeof remember<boolean>>>();

  /** Whether a company managed the account when someone signed in. */
  function wasManaged(uid: string): Promise<boolean> {
    let known = managed.get(uid);
    if (known === undefined) {
      known = remember(
        keepMs,
        async () => (await documents.get(PEOPLE, uid))?.fields["managed"] === true,
      );
      managed.set(uid, known);
    }
    return known();
  }

  /** Undefined for someone whose address nobody confirmed. */
  async function personOf(
    { uid, email, email_verified }: Account,
    isManaged = () => wasManaged(uid),
  ): Promise<Person | undefined> {
    if (email === undefined || email_verified !== true) return undefined;
    return new Person(email, await access(), isManaged);
  }

  /**
   * Whether the company that has the address also manages the account. Anyone can make a Google account
   * with an address from elsewhere, and it stays verified when they have lost that address.
   */
  async function isManagedNow(who: Identity, token: unknown): Promise<boolean> {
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
    const isManaged = await isManagedNow(who, body?.googleToken);
    const person =
      who.firebase?.sign_in_provider === "google.com"
        ? await personOf(who, async () => isManaged)
        : undefined;
    if (person?.isKnown !== true) return problem(403, "This account may not see the flows.");
    if (!(await person.mayEnter())) {
      return problem(
        403,
        "No Google Workspace manages this account, so it needs a rule with its whole address. " +
          "Ask whoever runs this site.",
      );
    }
    if (Date.now() - (who.auth_time ?? 0) * 1000 > FRESH_MS) {
      return problem(401, "The sign-in is too old. Try again.");
    }
    // The session can't say this, and later requests have to know.
    if (!(await documents.patch(PEOPLE, who.uid, { managed: isManaged }))) {
      await documents.create(PEOPLE, who.uid, { managed: isManaged });
    }
    managed.delete(who.uid);
    await endSession(request);
    return answer(204, null, { "Set-Cookie": sessionCookie(await sessions.start(who.uid)) });
  }

  async function endSession(request: Request): Promise<void> {
    const cookie = cookieOf(request);
    if (cookie !== undefined) await sessions.end(cookie);
  }

  /** Who asks, if they are signed in and may see anything. */
  async function visitor(request: Request): Promise<Person | undefined> {
    const cookie = cookieOf(request);
    const who = cookie === undefined ? undefined : await sessions.read(cookie);
    // Asked every time: who is taken off the rules is out, whatever their session says.
    const person = who && (await personOf(who));
    return person && (await person.mayEnter()) ? person : undefined;
  }

  /** What someone sees who isn't signed in, at any address. It comes back there afterwards. */
  async function askToSignIn(request: Request): Promise<Response> {
    if (!wantsPage(request)) {
      return problem(401, "Sign in first.");
    }
    return answer(401, await gateway.login("page.html"), {
      "Content-Type": contentType("page.html"),
      "Content-Security-Policy": gateway.loginPolicy,
    });
  }

  /** The projects that someone may see, by title. */
  async function projectsFor(person: Person): Promise<Projects> {
    const [{ projects }, made] = await Promise.all([contents(), documents.list(PROJECTS)]);
    const published = new Set(projects.map(({ id }) => id));
    const waiting = made
      .filter(({ id }) => isProject(id) && !published.has(id))
      .map(({ id, fields }): Listed => {
        return { id, title: `${fields["title"] ?? id}`, flows: 0, pulls: 0, cover: [] };
      });
    const all = [...projects, ...waiting].sort((a, b) => a.title.localeCompare(b.title, "en"));
    const may = await Promise.all(all.map(({ id }) => person.maySee(id)));
    return {
      schema: 2,
      projects: all.filter((_, at) => may[at]),
      ...(person.isOwner && { owner: true }),
      account: person.email,
    };
  }

  const page = (status: number, text: string): Response =>
    answer(status, text, { ...viewerHeaders, "Content-Type": contentType("page.html") });

  /** The first page: the project, or all of them when there are several. */
  async function front(person: Person): Promise<Response> {
    const { projects } = await projectsFor(person);
    const [only] = projects;
    // An owner can also add one here.
    if (only !== undefined && projects.length === 1 && !person.isOwner) {
      return answer(303, null, { Location: `/${only.id}/` });
    }
    return page(200, homePage(gateway.title, projects, person));
  }

  /** The settings of a project, for an owner: the page, and what it asks for. */
  async function settings(
    request: Request,
    person: Person,
    project: string,
    path: string | undefined,
  ): Promise<Response> {
    if (!person.isOwner) return problem(403, "Only an owner of this site may change settings.");
    if (request.method !== "GET" && request.method !== "HEAD" && !isOwnScript(request)) {
      return problem(403, "This can only be changed on the settings page.");
    }
    if (path !== undefined) {
      return answerSettings(gateway, request, { project, path, by: person.email }, () => {
        access.forget();
        contents.forget();
      });
    }
    const { projects } = await projectsFor(person);
    const known = projects.find(({ id }) => id === project);
    return known === undefined
      ? page(404, missingPage())
      : page(200, settingsPage(gateway.title, known, person));
  }

  /** What someone who is signed in gets at an address. */
  async function show(request: Request, person: Person, path: string): Promise<Response> {
    if (path === "") return front(person);
    if (path === "_projects") {
      if (!person.isOwner) return problem(403, "Only an owner of this site may add a project.");
      if (request.method !== "POST") return problem(405, "Only POST.", { Allow: "POST" });
      if (!isOwnScript(request)) return problem(403, "This can only be done on the first page.");
      return asPrivate(await createProject(gateway, request));
    }

    const [id = "", ...rest] = path.split("/");
    if (!isProject(id) || !(await person.maySee(id))) {
      return wantsPage(request) ? page(404, missingPage()) : problem(404, "Not found.");
    }
    // Everything the viewer asks for is next to its page, so its address ends with a slash.
    if (rest.length === 0) return answer(308, null, { Location: `/${id}/` });
    const inside = rest.join("/");
    if (rest[0] === "settings") {
      const wanted = rest.length > 1 ? rest.slice(1).join("/") : undefined;
      return asPrivate(await settings(request, person, id, wanted));
    }
    if (inside.startsWith("data/")) {
      const wanted = inside.slice("data/".length);
      if (wanted === paths.projectList) {
        const list = JSON.stringify(await projectsFor(person));
        return found(request, wanted, new TextEncoder().encode(list));
      }
      const content = isReadable(wanted) ? await files.read(`${id}/${wanted}`) : undefined;
      return found(request, wanted, content);
    }
    const file = inside === "" ? "index.html" : inside;
    return found(request, file, await gateway.viewer(file));
  }

  return async (request) => {
    const path = pathOf(request.url);
    if (path === undefined) return problem(400, "This is not an address.");
    if (path === "_auth/session") {
      if (request.method !== "POST") return problem(405, "Only POST.", { Allow: "POST" });
      return signIn(request);
    }
    if (path.startsWith("_api/")) {
      return asPrivate(await answerApi({ documents, files }, request, path.slice("_api/".length)));
    }
    const change = /^(_projects|[a-z0-9-]+\/settings\/.+)$/.test(path);
    if (request.method !== "GET" && request.method !== "HEAD" && !change) {
      return problem(405, "This only reads.", { Allow: "GET, HEAD" });
    }
    if (path === "_auth/logout") {
      await endSession(request);
      return answer(303, null, { Location: "/", "Set-Cookie": sessionCookie("", 0) });
    }
    if (/^_auth\/(login\.js|login\.css|site\.css|home\.js|settings\.js)$/.test(path)) {
      const file = path.slice("_auth/".length);
      return found(request, file, await gateway.login(file));
    }
    const person = await visitor(request);
    if (person === undefined) return askToSignIn(request);
    const response = await show(request, person, path);
    const cookie = cookieOf(request);
    // Every page they open starts the time again, so whoever comes back stays signed in.
    if (cookie !== undefined && wantsPage(request)) {
      response.headers.set("Set-Cookie", sessionCookie(cookie));
    }
    return response;
  };
}

const wantsPage = (request: Request): boolean =>
  (request.headers.get("Accept") ?? "").includes("text/html");

/**
 * Whether a script of the site itself asks. Another site can make a browser send a form with the session of
 * someone, but not JSON, and browsers say where a request comes from.
 */
function isOwnScript({ headers }: Request): boolean {
  const from = headers.get("Sec-Fetch-Site");
  return (
    (from === null || from === "same-origin") &&
    /^application\/json\b/.test(headers.get("Content-Type") ?? "")
  );
}

/** Nobody in between keeps it. */
function asPrivate(response: Response): Response {
  if (!response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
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

function cookieOf({ headers }: Request): string | undefined {
  for (const part of (headers.get("Cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim() || undefined;
  }
  return undefined;
}

const sessionCookie = (value: string, seconds = UNUSED_DAYS * 24 * 60 * 60): string =>
  `${SESSION_COOKIE}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Lax`;
