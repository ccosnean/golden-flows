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
      data: { name: "Tests" },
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

test("keeps someone signed in until they sign out, or their account is disabled", async ({
  page,
}) => {
  await signInAs(page, "robin@example.com", "example.com");
  await page.goto("/");
  const [cookie] = await page.context().cookies();
  const days = ((cookie?.expires ?? 0) - Date.now() / 1000) / (24 * 60 * 60);
  expect(days).toBeGreaterThan(399);
  // The only project of someone opens at once, so they sign out from inside it.
  await page
    .getByRole("banner")
    .getByTitle(/^(Another project|Your account)$/)
    .click();
  await page.getByRole("link", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  // Not even with a copy of the cookie.
  const headers = { Cookie: `__session=${cookie?.value}` };
  await expect.poll(async () => (await page.request.get("/shop/", { headers })).status()).toBe(401);

  await signInAs(page, "robin@example.com", "example.com");
  expect((await page.request.get("/shop/")).status()).toBe(200);
  const accounts = `${auth}/identitytoolkit.googleapis.com/v1/projects/${site.project}/accounts`;
  const admin = { Authorization: "Bearer owner" };
  const found = await page.request.post(`${accounts}:lookup`, {
    headers: admin,
    data: { email: ["robin@example.com"] },
  });
  const { users } = (await found.json()) as { users: { localId: string }[] };
  const disable = (disableUser: boolean) =>
    page.request.post(`${accounts}:update`, {
      headers: admin,
      data: { localId: users[0]?.localId, disableUser },
    });
  await disable(true);
  try {
    await expect.poll(async () => (await page.request.get("/shop/")).status()).toBe(401);
  } finally {
    await disable(false);
  }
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
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "New project" }).click();
  await dialog.getByLabel("Name").fill("Night Bus!");
  await expect(dialog.getByLabel("Address")).toHaveValue("night-bus");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/night-bus\/settings$/);
  await expect(page.getByRole("heading", { name: "Get Night Bus! on the site" })).toBeVisible();
  await expect(page.getByText(`"site": "${address}/night-bus/"`)).toBeVisible();

  await page.getByRole("link", { name: "Access" }).click();
  const people = page.getByRole("list", { name: "Who may see it" }).getByRole("listitem");
  await expect(people).toContainText(["olive@example.com", "*@example.com"]);
  await page.getByRole("button", { name: "Add people" }).click();
  await dialog.getByLabel("Address").fill("*");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Write an address");
  await dialog.getByLabel("Address").fill("guest@elsewhere.example");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toBeHidden();
  await expect(people.filter({ hasText: "guest@" })).toContainText("This project");

  await page.getByRole("button", { name: "Add people" }).click();
  await dialog.getByLabel("Address").fill("brief@elsewhere.example");
  await dialog.getByRole("button", { name: "Add" }).click();
  await page.getByRole("button", { name: "Remove brief@elsewhere.example" }).click();
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(dialog).toBeHidden();
  await expect(people.filter({ hasText: "brief@" })).toHaveCount(0);

  await page.getByRole("link", { name: "API keys" }).click();
  await page.getByRole("button", { name: "Generate key" }).click();
  await dialog.getByLabel("Name").fill("GitHub");
  await dialog.getByRole("button", { name: "Generate" }).click();
  await expect(dialog).toContainText("the only time it is shown");
  const key = (await dialog.locator(".secret code").textContent()) ?? "";
  // Escape is pressed by habit, and the key would be lost.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(dialog).toContainText("It can't be shown again");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key);
  expect(await page.content()).not.toContain(key);
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.reload();
  const row = page.getByRole("list", { name: "API keys" }).getByRole("listitem");
  await expect(row).toContainText("Never used");
  expect(await page.content()).not.toContain(key);

  keys.set("night-bus", key);
  await publishTo("night-bus", "build", "part-1", "--complete");
  await expect(async () => {
    await page.goto("/night-bus/");
    await expect(page.getByRole("main").getByRole("heading", { level: 3 }).first()).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  await page.keyboard.press("o");
  await page.getByRole("link", { name: "Settings of this project" }).click();
  await page.getByRole("link", { name: "API keys" }).click();
  await expect(row).toContainText("Used");
  await row.getByRole("button", { name: "Retract GitHub" }).click();
  await dialog.getByRole("button", { name: "Retract key" }).click();
  await expect(page.getByText("Retracted (1)")).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible({ timeout: 500 });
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

test("lets an owner delete a project, with everything in it", async ({ page }) => {
  await signInAs(page, "olive@example.com");
  await page.goto("/night-bus/settings#delete");
  await page.getByRole("button", { name: "Delete project…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 version of its main line");
  const send = dialog.getByRole("button", { name: "Delete for good" });
  await expect(send).toBeDisabled();
  await dialog.getByLabel("Address of the project").fill("night-bus");
  await expect(send).toBeDisabled();
  await dialog.getByLabel("I know that nobody can bring it back").check();
  await dialog.getByLabel("Address of the project").fill("night");
  await expect(send).toBeDisabled();
  await dialog.getByLabel("Address of the project").fill("night-bus");
  await send.click();
  await expect(page).toHaveURL(`${address}/`);
  await expect(page.locator('a[href^="/night-bus/"]')).toHaveCount(0);
  await expect(page.locator('a[href="/shop/"]')).toHaveCount(1);
  expect((await page.request.get("/night-bus/data/index/main.json")).status()).toBe(404);
  // Nothing in the bucket, asked directly, and nothing in the database.
  const owner = { headers: { Authorization: "Bearer owner" } };
  const bucket = await fetch(`${storage}/storage/v1/b/${site.bucket}/o?prefix=night-bus/`, owner);
  expect(((await bucket.json()) as { items?: object[] }).items ?? []).toEqual([]);
  for (const collection of ["keys", "projects", "access"]) {
    const response = await fetch(`${documents}/${collection}`, owner);
    expect(await response.text()).not.toContain("night-bus");
  }
});

test("says so when something in the browser stops the code of the viewer", async ({ page }) => {
  await signInAs(page, "robin@example.com", "example.com");
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/shop/");
  await expect(page.getByText("The page could not load its code.")).toBeVisible({ timeout: 8000 });
});
