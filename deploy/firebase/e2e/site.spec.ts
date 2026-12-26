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

const auth = "http://127.0.0.1:5402";
const storage = "http://127.0.0.1:5403";
const access = `http://127.0.0.1:5408/v1/projects/${site.project}/databases/(default)/documents/access`;
const command = createRequire(import.meta.url).resolve("@golden-flows/cli/bin/golden-flows.js");

let project: SampleProject;

/** The command as a workflow runs it: it publishes to the bucket. */
const publish = (...args: string[]): Promise<string> => publishTo("shop", ...args);

async function publishTo(folder: string, ...args: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, [command, ...args], {
    cwd: project.root,
    env: {
      ...process.env,
      STORAGE_EMULATOR_HOST: storage,
      GOLDEN_FLOWS_STORE: `gs://${site.bucket}/${folder}`,
    },
  });
  return stdout;
}

/** What an owner does in the console: a rule is a document with that name, and nothing in it. */
async function setRule(rule: string, method: "PATCH" | "DELETE" = "PATCH"): Promise<void> {
  const response = await fetch(`${access}/${encodeURIComponent(rule)}`, {
    method,
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    ...(method === "PATCH" && { body: "{}" }),
  });
  if (!response.ok) throw new Error(`Firestore answered ${response.status}.`);
}

test.beforeAll(async () => {
  await setRule("*@example.com");
  await setRule("kit@example.com");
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

// Last: from here on the site has two projects.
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
  await expect(cards).toHaveCount(2);
  const picture = cards.first().locator("img").first();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await page.locator('a[href="/shop/"]').click();
  await expect(page).toHaveURL(/\/shop\/$/);

  await page.getByRole("button", { name: "Another project" }).click();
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
  await expect(cards).toHaveCount(2);
  expect(problems).toEqual([]);
});

test("says so when something in the browser stops the code of the viewer", async ({ page }) => {
  await signInAs(page, "robin@example.com", "example.com");
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/shop/");
  await expect(page.getByText("The page could not load its code.")).toBeVisible({ timeout: 8000 });
});
