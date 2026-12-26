import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import {
  declined,
  payLater,
  SampleProject,
  signIn,
  welcome,
} from "../../../packages/cli/test/sample.ts";
import { site } from "../test/sample_site.ts";

const address = "http://127.0.0.1:5400";
const auth = "http://127.0.0.1:5402";
const storage = "http://127.0.0.1:5403";
const documents = `http://127.0.0.1:5408/v1/projects/${site.project}/databases/(default)/documents`;
const access = `${documents}/access`;
const command = createRequire(import.meta.url).resolve("@golden-flows/cli/bin/golden-flows.js");

let project: SampleProject;

const keys = new Map<string, string>();

/** The command as a workflow runs it: it publishes through the API, with a key. */
const publish = (...args: string[]): Promise<string> => publishTo("shop", ...args);

async function publishTo(folder: string, ...args: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, [command, ...args], {
    cwd: project.root,
    env: {
      ...process.env,
      GOLDEN_FLOWS_API_KEY: keys.get(folder),
      GOLDEN_FLOWS_STORE: `${address}/${folder}`,
    },
  });
  return stdout;
}

/** What someone does in the console: a rule is a document with that name, and nothing in it. */
const setRule = (rule: string, method?: "PATCH" | "DELETE"): Promise<void> =>
  setDocument("access", rule, method);

async function setDocument(
  collection: string,
  id: string,
  method: "PATCH" | "DELETE" = "PATCH",
): Promise<void> {
  const response = await fetch(`${documents}/${collection}/${encodeURIComponent(id)}`, {
    method,
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    ...(method === "PATCH" && { body: "{}" }),
  });
  if (!response.ok) throw new Error(`Firestore answered ${response.status}.`);
}

test.beforeAll(async ({ playwright }) => {
  await setDocument("owners", "olive@example.com");
  await setRule("*@example.com");
  await setRule("kit@example.com");
  const owner = await playwright.request.newContext({ baseURL: address });
  const data = await tokensOf(owner, "olive@example.com");
  expect((await owner.post("/_auth/session", { data })).status()).toBe(204);
  for (const folder of ["shop", "tickets"]) {
    const made = await owner.post(`/${folder}/settings/keys`, {
      data: { kind: "publish", name: "Tests" },
    });
    keys.set(folder, ((await made.json()) as { text: string }).text);
  }
  await owner.dispose();
  project = new SampleProject();
  project.record([signIn("blue"), declined]);
  project.commit("Sign in (#1)");
  await publish("build", "--complete");
  project.git("checkout", "--quiet", "-b", "work");
  // Several at once, as when many pull requests are recorded in the same minutes.
  const commits: string[] = [];
  for (const [at, flow] of [payLater, welcome, payLater].entries()) {
    project.record([signIn("red"), declined, flow], `part-${at}`);
    commits.push(project.commit(`Work ${at}`));
  }
  await Promise.all(
    commits.map((commit, at) =>
      publish("build", `part-${at}`, "--complete", "--pull", `${at + 2}`, "--commit", commit),
    ),
  );
});
test.afterAll(() => project.remove());

/** What Google and Firebase Auth do when someone signs in, without the window. */
async function tokensOf(request: APIRequestContext, email: string, hd?: string) {
  const identity = JSON.stringify({ sub: email, email, email_verified: true, hd });
  const response = await request.post(
    `${auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=not-a-key`,
    {
      data: {
        postBody: `providerId=google.com&id_token=${encodeURIComponent(identity)}`,
        requestUri: "http://127.0.0.1",
        returnSecureToken: true,
      },
    },
  );
  const { idToken } = (await response.json()) as { idToken: string };
  return { idToken, googleToken: identity };
}

/** `hd` is the Google Workspace that manages the account, if one does. */
async function signInAs(page: Page, email: string, hd?: string): Promise<number> {
  const data = await tokensOf(page.request, email, hd);
  const response = await page.request.post("/_auth/session", { data });
  return response.status();
}

test("gives nothing to a visitor who isn't signed in", async ({ page, request }) => {
  for (const path of ["/", "/shop/", "/shop/data/index/main.json", "/shop/data/index/pulls.json"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
  // The function has an address of its own.
  const direct = `http://127.0.0.1:5401/${site.project}/${site.region}/site/shop/`;
  expect((await request.get(direct)).status()).toBe(401);
  // So has the bucket, for whoever knows its name.
  const file = encodeURIComponent("shop/index/main.json");
  const open = await request.get(`${storage}/v0/b/${site.bucket}/o/${file}?alt=media`);
  expect(open.status()).toBe(403);
  // And the rules: nobody reads them, or writes one for themselves.
  expect((await request.get(access)).status()).toBe(403);
  const own = await request.patch(`${access}/${encodeURIComponent("me@evil.example")}`, {
    data: {},
  });
  expect(own.status()).toBe(403);

  await page.goto("/shop/#/pull-2/changes");
  await expect(page.getByRole("heading")).toHaveText(site.title);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeEnabled();
});

test("refuses who has no rule, and who only has an address of the company", async ({ page }) => {
  expect(await signInAs(page, "robin@elsewhere.example", "elsewhere.example")).toBe(403);
  expect(await signInAs(page, "left@example.com")).toBe(403);
  await page.goto("/shop/");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("follows the rules as they change, also for who is signed in", async ({ page }) => {
  const status = async () => (await page.request.get("/shop/")).status();
  expect(await signInAs(page, "guest@elsewhere.example")).toBe(403);
  await setRule("guest@elsewhere.example");
  await expect.poll(() => signInAs(page, "guest@elsewhere.example")).toBe(204);
  expect(await status()).toBe(200);
  await setRule("guest@elsewhere.example", "DELETE");
  await expect.poll(status).toBe(401);
});

test("shows the flows to a colleague, at the address they were sent", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  expect(await signInAs(page, "robin@example.com", "example.com")).toBe(204);
  await page.goto("/shop/#/flow/account/sign_in");
  await expect(page.getByRole("article").getByRole("heading", { level: 1 })).toHaveText("Sign in");
  const pictures = page.getByRole("article").locator("img");
  await expect(pictures).toHaveCount(2);
  for (const picture of await pictures.all()) {
    await expect
      .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
  expect(problems).toEqual([]);
  await page.goto("/");
  await expect(page).toHaveURL(/\/shop\/$/);
});

test("signs in with the window of Google, and stays where the link led", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => {
    // Google's script sometimes reports how fast it was. That is refused on purpose: nothing needs it.
    if (message.text().includes("https://apis.google.com/js/gen_204?")) return;
    if (/Content Security Policy/.test(message.text())) refused.push(message.text());
  });
  await page.goto("/shop/#/pull-2/changes");
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("button", { name: "Sign in with Google" }).click(),
  ]);
  // Its buttons do nothing before.
  await popup.waitForLoadState();
  await popup.locator("#add-account-button").click();
  await popup.locator("#email-input").fill("kit@example.com");
  await popup.locator("#sign-in").click();
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("Work 0");
  expect(page.url()).toContain("/shop/#/pull-2/changes");
  expect(refused).toEqual([]);
});

test("asks to sign in again when a session has run out", async ({ page }) => {
  await signInAs(page, "robin@example.com", "example.com");
  await page.goto("/shop/#/flow/account/sign_in");
  await expect(page.getByRole("article")).toBeVisible();
  await page.context().clearCookies();
  // Only the part after the # changes: the page stays, and asks for more data.
  await page.goto("/shop/#/flow/checkout/payment_declined");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  expect(page.url()).toContain("/shop/#/flow/checkout/payment_declined");
});

test("lost no pull request that was published at the same time", async ({ page }) => {
  await signInAs(page, "robin@example.com", "example.com");
  const response = await page.request.get("/shop/data/index/pulls.json");
  const { pulls } = (await response.json()) as { pulls: { number: number }[] };
  expect(pulls.map(({ number }) => number).sort()).toEqual([2, 3, 4]);
});

/** Someone who sets up a project, from its name to the first flows, and then ends the key. */
test("lets an owner add a project, let someone see it, and make and retract a key", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await signInAs(page, "olive@example.com");
  await page.goto("/");
  await page.getByLabel("Name").fill("Night Bus");
  await page.getByRole("button", { name: "Add project" }).click();
  await expect(page).toHaveURL(/\/night-bus\/settings$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Night Bus");

  const people = page.getByRole("list", { name: "Who may see it" }).getByRole("listitem");
  await expect(people).toContainText(["olive@example.com", "*@example.com"]);
  await page.getByLabel("Address").fill("guest@elsewhere.example");
  await page.getByRole("button", { name: "Allow" }).click();
  await expect(people.filter({ hasText: "guest@" })).toContainText("In this project");
  await page.getByLabel("Address").fill("*");
  await page.getByRole("button", { name: "Allow" }).click();
  await expect(page.getByRole("alert").first()).toContainText("Write an address");

  await page.getByLabel("Name").fill("GitHub");
  await page.getByRole("button", { name: "Generate key" }).click();
  const shown = page.getByRole("status");
  await expect(shown).toContainText("the only time it is shown");
  const key = (await shown.locator("code").textContent()) ?? "";
  await shown.getByRole("button", { name: "Copy and hide" }).click();
  await expect(shown).toContainText("It can't be shown again");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key);
  expect(await page.content()).not.toContain(key);
  await page.reload();
  const row = page.getByRole("list", { name: "Keys" }).getByRole("listitem");
  await expect(row).toContainText("never used");
  expect(await page.content()).not.toContain(key);

  keys.set("night-bus", key);
  await publishTo("night-bus", "build", "part-1", "--complete");
  await page.goto("/night-bus/");
  await expect(page.getByRole("main").getByRole("heading", { level: 3 }).first()).toBeVisible();
  await page.keyboard.press("o");
  await page.getByRole("link", { name: "Settings of this project" }).click();
  await expect(row).toContainText("last used");
  await row.getByRole("button", { name: "Retract GitHub" }).click();
  await row.getByRole("button", { name: "Retract for good GitHub" }).click();
  await expect(row).toContainText("retracted");
  await expect(publishTo("night-bus", "build", "part-1", "--complete")).rejects.toThrow(
    'The key "GitHub" was retracted',
  );
  expect(problems.filter((one) => !one.includes("400"))).toEqual([]);
});

test("shows someone only the projects that their rule names", async ({ page }) => {
  await expect.poll(() => signInAs(page, "guest@elsewhere.example")).toBe(204);
  expect((await page.request.get("/night-bus/")).status()).toBe(200);
  expect((await page.request.get("/shop/")).status()).toBe(404);
  expect((await page.request.get("/shop/data/index/main.json")).status()).toBe(404);
  expect((await page.request.get("/night-bus/settings")).status()).toBe(403);
});

// Last: from here on the site has another project.
test("lets someone choose between projects, and go from one to the other", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await publishTo("tickets", "build", "part-1", "--complete");
  await signInAs(page, "robin@example.com", "example.com");
  await expect(async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: site.title })).toBeVisible({ timeout: 500 });
  }).toPass();
  const cards = page.getByRole("main").getByRole("listitem");
  await expect(cards).toHaveCount(3);
  const picture = cards.first().locator("img").first();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.locator('a[href="/shop/"]').click();
  await expect(page).toHaveURL(/\/shop\/$/);

  await page.getByRole("banner").getByTitle("Another project").click();
  const list = page.getByRole("dialog", { name: "Projects" });
  await expect(list.locator('[aria-current="true"]')).toHaveAttribute("href", "../shop/");
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await page.keyboard.press("o");
  await list.locator('a[href="../tickets/"]').click();
  await expect(page).toHaveURL(/\/tickets\/$/);
  await expect(page.getByRole("main").getByRole("heading", { level: 3 }).first()).toBeVisible();
  await page.keyboard.press("o");
  await list.getByRole("link", { name: "All projects" }).click();
  await expect(cards).toHaveCount(3);
  expect(problems).toEqual([]);
});

test("says so when something in the browser stops the code of the viewer", async ({ page }) => {
  await signInAs(page, "robin@example.com", "example.com");
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/shop/");
  await expect(page.getByText("The page could not load its code.")).toBeVisible({ timeout: 8000 });
});
