import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readRules } from "../src/firestore.ts";
import { readGoogleToken } from "../src/google.ts";
import { remember } from "../src/remember.ts";
import { readRule } from "../src/rules.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a rule", () => {
  it.each<[string, string, boolean]>([
    ["robin@example.com", "robin@example.com", true],
    [" Robin@Example.com ", "rOBIN@example.COM", true],
    ["robin@example.com", "xrobin@example.com", false],
    ["robin@example.com", "robin@example.com.evil.io", false],
    // A dot is a dot.
    ["robin.vale@example.com", "robinxvale@example.com", false],
    ["robin+a@example.com", "robin+a@example.com", true],
    ["*@example.com", "kit@example.com", true],
    ["*@example.com", "kit@sub.example.com", false],
    ["*@example.com", "kit@notexample.com", false],
    ["*@example.com", "kit@evil.io@example.com", false],
    ["*@example.com", "kit@examplexcom", false],
    ["design-*@example.com", "design-kit@example.com", true],
    ["design-*@example.com", "kit@example.com", false],
  ])("%j with %j: %s", (rule, email, matches) => {
    expect(readRule(rule)?.matches(email)).toBe(matches);
  });

  it.each(["", "*", "example.com", "@example.com", "*@*", "*@*.com", "*@com", "a b@example.com"])(
    "%j isn't one",
    (text) => expect(readRule(text)).toBeUndefined(),
  );

  it("is wide when it can be about several people", () => {
    expect(readRule("*@example.com")?.isWide).toBe(true);
    expect(readRule("robin@example.com")?.isWide).toBe(false);
  });
});

describe("the rules in Firestore", () => {
  const firestore = { project: "flows", token: async () => "secret" };
  const named = (...ids: string[]) => ids.map((id) => ({ name: `projects/x/access/${id}` }));

  it("are read to the last page, without what isn't a rule", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ documents: named("*@example.com", "*"), nextPageToken: "two" }),
      )
      .mockResolvedValueOnce(Response.json({ documents: named("kit@example.org") }));
    vi.stubGlobal("fetch", asked);
    const rules = await readRules(firestore);
    expect(rules.map(({ text }) => text)).toEqual(["*@example.com", "kit@example.org"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"*" in access is not a rule'));
    expect(asked.mock.calls[1]?.[0]).toContain("pageToken=two");
    expect(asked.mock.calls[0]?.[0]).toMatch(
      /^https:\/\/firestore\.googleapis\.com\/v1\/projects\/flows\/databases\/\(default\)\/documents\/access\?/,
    );
    expect(asked.mock.calls[0]?.[1].headers).toEqual({ Authorization: "Bearer secret" });
  });

  it("are none when there are none, and an error when they can't be read", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));
    expect(await readRules(firestore)).toEqual([]);
    vi.stubGlobal("fetch", async () => new Response("", { status: 403 }));
    await expect(readRules(firestore)).rejects.toThrow("roles/datastore.viewer");
  });
});

describe("a token of Google", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const { privateKey: another } = await generateKeyPair("RS256");
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256" }] });
  const token = (issuer: string, ends: string, key = privateKey) =>
    new SignJWT({ email: "robin@example.com", hd: "example.com" })
      .setProtectedHeader({ alg: "RS256" })
      .setSubject("7")
      .setIssuer(issuer)
      .setExpirationTime(ends)
      .sign(key);

  it("says who manages the account", async () => {
    expect(await readGoogleToken(await token("https://accounts.google.com", "1h"), keys)).toEqual({
      sub: "7",
      email: "robin@example.com",
      hd: "example.com",
    });
  });

  it("is refused when someone else made it, or it is old", async () => {
    for (const made of [
      token("https://accounts.google.com", "1h", another),
      token("https://evil.example", "1h"),
      token("https://accounts.google.com", "-1h"),
      Promise.resolve('{"sub":"7","hd":"example.com"}'),
    ]) {
      await expect(readGoogleToken(await made, keys)).rejects.toThrow();
    }
  });
});

it("an answer is remembered for a while, and a failure not at all", async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("up");
  const ask = remember(1000, load);
  await expect(ask()).rejects.toThrow("down");
  expect(await ask()).toBe("up");
  await ask();
  expect(load).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1001);
  await ask();
  expect(load).toHaveBeenCalledTimes(3);
});
