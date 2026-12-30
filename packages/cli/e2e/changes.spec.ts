import type { Page } from "@playwright/test";
import { expect, test } from "./project.ts";

const cards = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 });
const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("switches to a pull request and back, from any page", async ({ page, served }) => {
  await page.goto(served.url);
  await page.getByRole("button", { name: /^Pull requests 1/ }).click();
  const list = page.getByRole("dialog", { name: "Pull requests" });
  await expect(list.getByRole("link", { name: /^Main/ })).toHaveAttribute("aria-current", /./);
  await expect(list.getByRole("list", { name: "Open pull requests" })).toContainText(
    /Pay in 30 days.*#4 by Robin.*1 not expected.*1 flow changed.*1 new.*1 removed/,
  );
  const review = list.getByRole("link", { name: "Open on GitHub" });
  await expect(review).toHaveAttribute("href", "https://github.com/example/shop/pull/4");

  await list.getByRole("link", { name: /Pay in 30 days/ }).click();
  await expect(page).toHaveURL(/#\/pull-4\/changes$/);
  await expect(title(page)).toHaveText("Pay in 30 days");
  // Compared with main as it was when the pull request left it, not as it is now.
  await expect(page.getByRole("main")).toContainText("Compared with the app as it was at #2");
  await page.keyboard.press("p");
  await expect(list.getByRole("link", { name: /^Main/ })).not.toHaveAttribute("aria-current");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back to the current flows" }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(cards(page)).toHaveCount(2);
});

test("stays in a pull request whatever is clicked", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-4/changes`);
  const inside = /#\/pull-4(\/|$|\?)/;
  await page.getByRole("link", { name: /^Flows/ }).click();
  await expect(cards(page)).toHaveText(["Sign in", "Pay in 30 days", "Pay: the card is declined"]);
  await expect(page).toHaveURL(inside);
  // The list says what is different, too.
  await expect(page.getByRole("main").getByText("New", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("main").getByText("Changed", { exact: true })).toHaveCount(1);

  await page.getByRole("link", { name: /Pay in 30 days/ }).click();
  await expect(page.getByRole("article")).toContainText("New in #4");
  await expect(page).toHaveURL(inside);
  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(cards(page)).toHaveCount(2);
  await expect(page).toHaveURL(inside);
  await page.keyboard.press("/");
  await page.keyboard.type("30 days");
  await expect(cards(page)).toHaveCount(1);
  await expect(page).toHaveURL(inside);
  await page.reload();
  await expect(page.getByRole("banner")).toContainText("#4Pay in 30 days");
});

test("shows only what changed, is new or was removed", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-4/changes`);
  await expect(cards(page)).toHaveText(["Welcome", "Sign in", "Pay in 30 days"]);
  const show = page.getByRole("group", { name: "Show" });
  await show.getByRole("button", { name: /^New 1/ }).click();
  await expect(cards(page)).toHaveText(["Pay in 30 days"]);
  await expect(page).toHaveURL(/show=new/);
  await page.keyboard.press("2");
  await expect(cards(page)).toHaveText(["Sign in"]);
  await page.reload();
  await expect(cards(page)).toHaveText(["Sign in"]);
  await expect(page.getByRole("main")).toContainText("1 screen changed only in Phone, Light");
  await page.keyboard.press("4");
  await expect(cards(page)).toHaveText(["Welcome"]);
  await page.keyboard.press("5");
  await expect(cards(page)).toHaveText(["Welcome"]);
  await page.keyboard.press("1");
  await page.getByRole("checkbox", { name: "Checkout" }).check();
  await expect(cards(page)).toHaveText(["Pay in 30 days"]);
  await expect(show).toContainText("Changed 0");
});

test("goes through the changes of a pull request by keyboard", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  await expect(title(page)).toHaveText("Sign in");
  await page.keyboard.press("p");
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  // The same flow, as the pull request makes it, compared at once.
  await expect(page).toHaveURL(/#\/pull-4\/flow\/account\/sign_in\?compare=side/);
  await expect(page.getByRole("article")).toContainText("2 of 3");
  await page.keyboard.press("j");
  await expect(title(page)).toHaveText("Pay in 30 days");
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await expect(title(page)).toHaveText("Welcome");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#\/pull-4\/changes/);
  await expect(title(page)).toHaveText("Pay in 30 days");
  await page.keyboard.press("w");
  await expect(page).toHaveURL(/#\/pull-4$/);
  await page.keyboard.press("Shift+P");
  await expect(page).toHaveURL(/#\/$/);
});

test("holds a pull request against what it said, worst first", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-4/changes`);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Filters",
    "Not expected 1",
    "Expected 1",
    "New 1",
  ]);
  // The rest is one line above the pictures, until someone opens it.
  const expected = main.getByRole("region", { name: "What the author expected to change" });
  const setup = main.getByRole("region", { name: "Recording setup edited" });
  await expect(expected).toBeHidden();
  await main.getByText("Details · 1 setup file edited").click();
  await expect(expected).toContainText("A red homeaccount/sign_in");
  await expect(setup).toContainText(".github/workflows/flows.yml");
  await page.getByRole("link", { name: /Sign in/ }).click();
  await expect(page.getByRole("article")).toContainText("ExpectedA red home");
  await page.keyboard.press("k");
  await expect(page.getByRole("article")).toContainText("Not expected");
});

test("remembers what someone has seen, until it changes again", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-4/changes`);
  const main = page.getByRole("main");
  await expect(main).toContainText("0 of 3 seen");
  const pictures = main.getByRole("listitem").filter({ hasText: "Welcome" }).locator("img");
  await expect(pictures).not.toHaveCount(0);
  await main.getByRole("button", { name: "Seen: Welcome" }).click();
  await expect(main).toContainText("1 of 3 seen");
  await expect(pictures).toHaveCount(0);
  await page.getByRole("link", { name: /Sign in/ }).click();
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: "Seen" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(main).toContainText("2 of 3 seen");
  // The flow the page came back to has the focus.
  await page.keyboard.press("j");
  await page.keyboard.press("e");
  await expect(main).toContainText("1 of 3 seen");

  // Another change of the same flow has another history.
  await page.evaluate(() => {
    const key = "golden-flows:seen:shop:pull-4";
    const marks = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(key, JSON.stringify({ ...marks, "account/sign_in": "another" }));
  });
  await page.reload();
  await expect(main).toContainText(/[01] of 3 seen/);
  await expect(main.getByRole("button", { name: "Seen: Sign in" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("compares a screen with how it was, in three ways", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-4/changes`);
  await page.getByRole("link", { name: /Sign in/ }).click();
  const article = page.getByRole("article");
  await expect(article).toContainText("1 screen changed since #2");
  // Only what is different, until someone wants the rest.
  await expect(article.locator("li[data-item]")).toHaveCount(1);
  await expect(article).toContainText("100% of the screen, in 1 place");
  await expect(article.getByRole("img", { name: "home, before" })).toBeVisible();
  await expect(article.locator(".changed-area")).toHaveCount(1);
  await page.keyboard.press("u");
  await expect(article.locator("li[data-item]")).toHaveCount(2);
  // Side by side, one that changed next to one that didn't: their pictures start at one height.
  const tops = await article
    .locator("li[data-item]")
    .evaluateAll((all) => all.map((one) => one.querySelector("img")?.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);

  await page.keyboard.press("v");
  const slider = page.getByRole("slider", { name: "home: how much of before to show" });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(slider).toHaveValue("100");
  await expect(page).toHaveURL(/compare=slider/);

  await page.keyboard.press("v");
  await expect(page).toHaveURL(/compare=highlight/);
  const painted = () =>
    article.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
      const pixel = canvas.getContext("2d")?.getImageData(5, 5, 1, 1).data;
      return [...(pixel ?? [])];
    });
  await expect.poll(painted).toEqual([229, 0, 125, 255]);
  await page.keyboard.press("c");
  await expect(page).not.toHaveURL(/compare=/);
});

test("compares any two versions of the main line", async ({ page, served }) => {
  await page.goto(`${served.url}#/changes`);
  await expect(cards(page)).toHaveText(["Welcome"]);
  await expect(page.getByRole("main")).toContainText("2 flows without a difference");
  await page.keyboard.press("[");
  await expect(cards(page)).toHaveText(["Sign in", "Pay: the card is declined"]);
  await expect(page).toHaveURL(/to=[0-9a-f]{10}/);
  await page.getByRole("button", { name: "Since the start" }).click();
  await expect(cards(page)).toHaveCount(3);
  await page.getByText("2 versions in between").click();
  await expect(page.getByRole("link", { name: "#2 A green home" })).toBeVisible();
  await page.getByRole("combobox", { name: "From" }).selectOption({ index: 1 });
  await expect(cards(page)).toHaveText(["Welcome"]);

  // A flow opened from here is compared over the same range.
  await page.getByRole("button", { name: "Since the start" }).click();
  await page.getByRole("link", { name: /Sign in/ }).click();
  await expect(page).toHaveURL(/compare=side.*with=|with=.*compare=side/);
  await expect(page.getByRole("article")).toContainText("1 screen changed since #1");
});

test("says what is wrong with a pull request that isn't there", async ({ page, served }) => {
  await page.goto(`${served.url}#/pull-99/changes`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("99");
  await page.getByRole("link", { name: "Back to the current flows" }).click();
  await expect(cards(page)).toHaveCount(2);
});

test("fits a pull request on a phone", async ({ page, served }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["changes", "flow/account/sign_in?compare=side"]) {
    await page.goto(`${served.url}#/pull-4/${path}`);
    await expect(page.getByRole("main").locator("img").first()).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(wide).toBe(false);
  }
});
