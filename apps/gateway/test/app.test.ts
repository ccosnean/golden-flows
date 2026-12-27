import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGateway, type Gateway, type Identity, SESSION_COOKIE } from "../src/app.ts";
import { bytes, MemoryDocuments, MemoryFiles, sessionOf } from "./memory.ts";

const picture = `objects/${"a".repeat(64)}.png`;
const now = () => Math.floor(Date.now() / 1000);
const member: Identity = {
  uid: "robin",
  email: "Robin@Example.com",
  email_verified: true,
  firebase: { sign_in_provider: "google.com", identities: { "google.com": ["7"] } },
};
/** A database with these rules, where Robin's company was known to manage the account. */
const allowing = (...rules: string[]): MemoryDocuments =>
  new MemoryDocuments({
    "people/robin": { managed: true },
    ...Object.fromEntries(rules.map((rule) => [`access/${rule}`, {}])),
  });

const bucket: Record<string, string> = {
  "shop/index/main.json": JSON.stringify({ flows: "x".repeat(4000) }),
  [`shop/${picture}`]: "png",
  "shop/refs/main.json": "{}",
  "shop/builds/abc/def.json": "{}",
};
const viewer: Record<string, string> = { "index.html": "<title>flows</title>", "assets/a.js": "1" };
const login: Record<string, string> = {
  "page.html": "<title>sign in</title>",
  "login.js": "sign()",
  "login.css": "p{}",
  "site.css": "ul{}",
};

/** A bucket with a main line in each of these. */
const holding = (...ids: string[]): MemoryFiles =>
  new MemoryFiles(Object.fromEntries(ids.map((id) => [`${id}/refs/main.json`, "{}"])));
const listed = (...ids: string[]): object => ({
  schema: 2,
  projects: ids.map((id) => ({ id, title: id, flows: 0, pulls: 0, cover: [] })),
  account: "robin@example.com",
});

const from = (files: Record<string, string>) => async (path: string) =>
  Object.hasOwn(files, path) ? bytes(files[path] ?? "") : undefined;

/** What is asked for, by whom: the cookie and the token that are "good" stand for the person in `who`. */
interface Asked {
  readonly who?: Identity;
  readonly method?: string;
  readonly cookie?: string;
  readonly body?: string;
  readonly headers?: Record<string, string>;
  readonly change?: Partial<Gateway>;
}

async function ask(
  path: string,
  { who, method = "GET", cookie, body, headers, change }: Asked = {},
) {
  const documents = change?.documents ?? allowing("*@example.com", "kit@example.org");
  const session = cookie === "good" && who ? await sessionOf(documents, who.uid) : cookie;
  const handle = createGateway({
    auth: {
      verifyIdToken: async (token) => {
        if (token !== "good" || who === undefined) throw new Error("not valid");
        return who;
      },
      account: async (uid) => (uid === who?.uid ? who : undefined),
    },
    // A token is what it says here, except one that isn't JSON.
    google: async (token) => JSON.parse(token),
    documents,
    files: new MemoryFiles(bucket),
    keepMs: 0,
    title: "Our flows",
    viewer: from(viewer),
    login: from(login),
    loginPolicy: "default-src 'none'",
    ...change,
  });
  return handle(
    new Request(`https://flows.example${path}`, {
      method,
      headers: { ...(session && { Cookie: `a=b; ${SESSION_COOKIE}=${session}` }), ...headers },
      ...(body !== undefined && { body }),
    }),
  );
}
const askSignedIn = (path: string, asked: Asked = {}) =>
  ask(path, { who: member, cookie: "good", ...asked });

const everything = ["/", "/shop", "/shop/", "/shop/assets/a.js", `/shop/data/${picture}`];

describe("without a session", () => {
  it.each([...everything, "/shop/data/index/main.json", "/nothing", "/_auth/page.html"])(
    "asks to sign in at %s and gives nothing away",
    async (path) => {
      const page = await ask(path, { headers: { Accept: "text/html" } });
      expect(page.status).toBe(401);
      expect(await page.text()).toBe(login["page.html"]);
      expect(page.headers.get("Content-Security-Policy")).toBe("default-src 'none'");
      expect(page.headers.get("Cache-Control")).toBe("private, no-store");
      const data = await ask(path);
      expect(data.status).toBe(401);
      expect(await data.json()).toEqual({ error: "Sign in first." });
    },
  );

  it("gives out what the sign-in page needs", async () => {
    const script = await ask("/_auth/login.js");
    expect([script.status, await script.text()]).toEqual([200, "sign()"]);
    expect((await ask("/_auth/login.css")).status).toBe(200);
  });

  it.each<[string, Identity]>([
    ["another domain", { ...member, email: "robin@example.org" }],
    ["a domain that ends the same", { ...member, email: "robin@notexample.com" }],
    ["a domain that starts the same", { ...member, email: "robin@example.com.evil.io" }],
    ["two domains", { ...member, email: "robin@example.com@evil.io" }],
    ["an address nobody verified", { ...member, email_verified: false }],
    ["no address", { uid: "robin", email_verified: true }],
  ])("a session of %s is none", async (_, who) => {
    for (const path of everything)
      expect((await ask(path, { who, cookie: "good" })).status).toBe(401);
  });

  it("a cookie that isn't valid is none", async () => {
    expect((await ask("/shop/", { who: member, cookie: "forged" })).status).toBe(401);
  });
});

describe("signing in", () => {
  const managed = { sub: "7", email: "robin@example.com", hd: "example.com" };
  const tokens = (google: object | string = managed): string =>
    JSON.stringify({
      idToken: "good",
      googleToken: typeof google === "string" ? google : JSON.stringify(google),
    });
  const signIn = (who: Identity | undefined, body = tokens(), change: Partial<Gateway> = {}) =>
    ask("/_auth/session", { ...(who && { who }), method: "POST", body, change });

  it("gives a session that lasts, and that no script can read", async () => {
    const response = await signIn({ ...member, auth_time: now() });
    expect(response.status).toBe(204);
    expect(response.headers.get("Set-Cookie")).toMatch(
      /^__session=gfs_\w{12}_[\w-]{43}; Max-Age=34560000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );
  });

  it.each<[string, number, Identity | undefined, string?]>([
    ["no token", 400, member, "{}"],
    ["no JSON", 400, member, "token"],
    ["a token that isn't valid", 401, undefined],
    ["an old sign-in", 401, { ...member, auth_time: now() - 3600 }],
    ["another domain", 403, { ...member, auth_time: now(), email: "robin@example.org" }],
    [
      "a password",
      403,
      { ...member, auth_time: now(), firebase: { sign_in_provider: "password" } },
    ],
  ])("refuses %s", async (_, status, who, body) => {
    const response = await signIn(who, body);
    expect(response.status).toBe(status);
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });

  it("only takes POST, and signing out takes the cookie away", async () => {
    expect((await ask("/_auth/session")).status).toBe(405);
    const out = await ask("/_auth/logout");
    expect([out.status, out.headers.get("Location")]).toEqual([303, "/"]);
    expect(out.headers.get("Set-Cookie")).toContain("__session=; Max-Age=0");
  });

  it.each<[string, string]>([
    ["no Workspace manages", tokens({ sub: "7", email: "robin@example.com" })],
    ["another person's token vouches for", tokens({ ...managed, sub: "8" })],
    ["a token of another address vouches for", tokens({ ...managed, email: "kit@example.com" })],
    ["a token that isn't valid vouches for", tokens("forged")],
    ["nothing vouches for", '{"idToken":"good"}'],
  ])("a rule with a * doesn't let in an account that %s", async (_, body) => {
    const response = await signIn({ ...member, auth_time: now() }, body);
    expect(response.status).toBe(403);
    expect(await response.text()).toContain("a rule with its whole address");
    expect(response.headers.get("Set-Cookie")).toBeNull();
  });

  it("a rule with a whole address lets in any Google account that has it", async () => {
    const kit = { ...member, uid: "kit", auth_time: now(), email: "kit@example.org" };
    expect((await signIn(kit, '{"idToken":"good"}')).status).toBe(204);
    const both = { documents: allowing("*@example.com", "robin@example.com") };
    const robin = { ...member, auth_time: now() };
    expect((await signIn(robin, '{"idToken":"good"}', both)).status).toBe(204);
  });

  it("without rules nobody gets in, and neither when they can't be read", async () => {
    const who = { ...member, auth_time: now() };
    expect((await signIn(who, tokens(), { documents: allowing() })).status).toBe(403);
    const documents = allowing("*@example.com");
    documents.list = () => Promise.reject(new Error("down"));
    const down = { documents };
    await expect(signIn(who, tokens(), down)).rejects.toThrow("down");
    await expect(askSignedIn("/shop/", { change: down })).rejects.toThrow("down");
  });

  it("remembers whether a company manages the account, for the requests after it", async () => {
    const documents = new MemoryDocuments({ "access/*@example.com": {} });
    const see = () => askSignedIn("/shop/", { change: { documents } });
    // A session from before this was remembered.
    expect((await see()).status).toBe(401);
    expect((await signIn({ ...member, auth_time: now() }, tokens(), { documents })).status).toBe(
      204,
    );
    expect((await see()).status).toBe(200);
    // They sign in again with an account that isn't managed anymore, by a rule of their own.
    await documents.create("access", "robin@example.com", {});
    await signIn({ ...member, auth_time: now() }, '{"idToken":"good"}', { documents });
    await documents.remove("access", "robin@example.com");
    expect((await see()).status).toBe(401);
  });

  it("who is taken off the rules is out at once", async () => {
    expect((await askSignedIn("/shop/")).status).toBe(200);
    const change = { documents: allowing("kit@example.org") };
    expect((await askSignedIn("/shop/", { change })).status).toBe(401);
  });
});

describe("with a session", () => {
  it("shows the viewer of a project, and its data", async () => {
    const page = await askSignedIn("/shop/");
    expect([page.status, await page.text()]).toEqual([200, viewer["index.html"]]);
    expect(page.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
    expect(page.headers.get("Cache-Control")).toBe("private, no-cache");
    const image = await askSignedIn(`/shop/data/${picture}`);
    expect([image.status, await image.text()]).toEqual([200, "png"]);
    expect(image.headers.get("Content-Type")).toBe("image/png");
    expect(image.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
  });

  it("goes to the only project, or lists them", async () => {
    const one = await askSignedIn("/");
    expect([one.status, one.headers.get("Location")]).toEqual([303, "/shop/"]);
    expect((await askSignedIn("/shop")).headers.get("Location")).toBe("/shop/");
    const several = await askSignedIn("/", {
      change: { files: holding("shop", "web") },
    });
    const page = await several.text();
    expect(page).toContain('href="/web/"');
    const none = await askSignedIn("/", { change: { files: holding() } });
    expect(await none.text()).toContain("Nothing has been published yet");
  });

  it("tells every project which others there are, and nobody else", async () => {
    const path = "/shop/data/index/projects.json";
    expect(await (await askSignedIn(path)).json()).toEqual(listed("shop"));
    expect((await ask(path)).status).toBe(401);
  });

  it.each([
    "/shop/data/refs/main.json",
    "/shop/data/builds/abc/def.json",
    "/shop/data/index/none.json",
    "/shop/nothing.js",
    "/web/data/index/main.json",
    "/Shop!/",
    "/shop%2Fdata%2Frefs%2Fmain.json",
  ])("has nothing at %s", async (path) => {
    expect((await askSignedIn(path)).status).toBe(404);
  });

  it.each(["/shop/data/..%2Frefs%2Fmain.json", "/shop/%5C..%5Cx", "/a%00b", "/%E0%A4%A"])(
    "refuses %s",
    async (path) => {
      expect((await askSignedIn(path)).status).toBe(400);
    },
  );

  it("sends what is large compressed, and what didn't change not at all", async () => {
    const path = "/shop/data/index/main.json";
    const packed = await askSignedIn(path, { headers: { "Accept-Encoding": "gzip, br" } });
    expect(packed.headers.get("Content-Encoding")).toBe("gzip");
    const body = Buffer.from(await packed.arrayBuffer());
    expect(body.length).toBeLessThan(200);
    expect(gunzipSync(body).toString()).toBe(bucket["shop/index/main.json"]);
    const tag = packed.headers.get("ETag") ?? "";
    for (const known of [tag, `W/${tag}`]) {
      const again = await askSignedIn(path, { headers: { "If-None-Match": known } });
      expect([again.status, await again.text()]).toEqual([304, ""]);
    }
    const plain = await askSignedIn(path);
    expect(plain.headers.get("Content-Encoding")).toBeNull();
    const head = await askSignedIn(path, { method: "HEAD" });
    expect([head.status, await head.text()]).toEqual([200, ""]);
  });

  it("only reads", async () => {
    for (const method of ["POST", "PUT", "DELETE"]) {
      expect((await askSignedIn("/shop/", { method })).status).toBe(405);
    }
  });
});

describe("staying signed in", () => {
  const DAY = 24 * 60 * 60_000;
  const html = { Accept: "text/html" };
  let account: (() => Promise<Identity | undefined>) | undefined;
  let documents: MemoryDocuments;
  let handle: ReturnType<typeof createGateway>;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    account = async () => member;
    documents = allowing("*@example.com");
    handle = createGateway({
      auth: {
        verifyIdToken: async () => ({ ...member, auth_time: now() }),
        account: async () => account?.(),
      },
      google: async () => ({ sub: "7", email: "robin@example.com", hd: "example.com" }),
      documents,
      files: new MemoryFiles(bucket),
      keepMs: 60_000,
      title: "Our flows",
      viewer: from(viewer),
      login: from(login),
      loginPolicy: "",
    });
  });
  afterEach(() => vi.useRealTimers());

  const open = (path: string, cookie = "", headers = {}): Promise<Response> =>
    handle(
      new Request(`https://flows.example${path}`, {
        headers: { Cookie: `__session=${cookie}`, ...headers },
      }),
    );
  async function signIn(cookie = ""): Promise<string> {
    const response = await handle(
      new Request("https://flows.example/_auth/session", {
        method: "POST",
        headers: { Cookie: `__session=${cookie}` },
        body: JSON.stringify({ idToken: "good", googleToken: "good" }),
      }),
    );
    return /^__session=([^;]+)/.exec(response.headers.get("Set-Cookie") ?? "")?.[1] ?? "";
  }
  const sessions = () => documents.list("sessions");

  it("goes on for years when someone comes back, and each page gives the cookie more time", async () => {
    const cookie = await signIn();
    for (let visit = 0; visit < 5; visit++) {
      vi.setSystemTime(Date.now() + 300 * DAY);
      const page = await open("/shop/", cookie, html);
      expect(page.status).toBe(200);
      expect(page.headers.get("Set-Cookie")).toContain(`__session=${cookie}; Max-Age=34560000;`);
    }
    // A picture that a browser keeps says nothing about who asked for it.
    const image = await open(`/shop/data/${picture}`, cookie);
    expect([image.status, image.headers.get("Set-Cookie")]).toEqual([200, null]);
  });

  it("ends when nobody used it for 400 days", async () => {
    const cookie = await signIn();
    vi.setSystemTime(Date.now() + 401 * DAY);
    expect((await open("/shop/", cookie)).status).toBe(401);
  });

  it("ends on signing out, also for whoever has a copy of the cookie", async () => {
    const [cookie, elsewhere] = [await signIn(), await signIn()];
    expect((await open("/shop/", cookie)).status).toBe(200);
    expect((await open("/_auth/logout", cookie)).status).toBe(303);
    expect((await open("/shop/", cookie)).status).toBe(401);
    expect((await open("/shop/", elsewhere)).status).toBe(200);
    expect(await sessions()).toHaveLength(1);
  });

  it("ends within a minute when the account is disabled, and not when Firebase is away", async () => {
    const cookie = await signIn();
    expect((await open("/shop/", cookie)).status).toBe(200);
    account = () => Promise.reject(new Error("away"));
    vi.setSystemTime(Date.now() + 61_000);
    await expect(open("/shop/", cookie)).rejects.toThrow("away");
    account = async () => member;
    expect((await open("/shop/", cookie)).status).toBe(200);
    account = async () => undefined;
    vi.setSystemTime(Date.now() + 61_000);
    expect((await open("/shop/", cookie)).status).toBe(401);
  });

  it("keeps no session that can be used from the database, and takes no other secret", async () => {
    const cookie = await signIn();
    const [kept] = await sessions();
    const secret = cookie.split("_").slice(2).join("_");
    expect(JSON.stringify(kept)).not.toContain(secret);
    for (const forged of [
      `gfs_${kept?.id}_${"x".repeat(43)}`,
      `gfk_${kept?.id}_${secret}`,
      `${kept?.id}`,
      "eyJhbGciOiJSUzI1NiJ9.e30.x",
    ]) {
      expect((await open("/shop/", forged)).status).toBe(401);
      await open("/_auth/logout", forged);
    }
    expect((await open("/shop/", cookie)).status).toBe(200);
  });

  it("has one session for a browser, also after signing in again", async () => {
    const before = await signIn();
    const after = await signIn(before);
    expect((await open("/shop/", before)).status).toBe(401);
    expect((await open("/shop/", after)).status).toBe(200);
  });
});
