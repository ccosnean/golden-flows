import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./project.ts";

const cards = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 });

test("lists the flows by feature, with their screens", async ({ page, served }) => {
  await page.goto(served.url);
  await expect(page).toHaveTitle("Corner Shop");
  await expect(cards(page)).toHaveText(["Sign in", "Pay: the card is declined"]);
  await expect(page.getByRole("status")).toContainText("2 flows in 2 features");
  await expect(page.getByRole("banner")).toContainText("Flows 2");
  await expect(page.getByRole("banner")).toContainText("#3");
  const picture = page.getByRole("main").locator("img").first();
  await expect(picture).toHaveJSProperty("naturalWidth", 60);

  await page.getByRole("button", { name: "Show 1 removed flow" }).click();
  await expect(cards(page)).toHaveText(["Sign in", "Welcome", "Pay: the card is declined"]);
});

test("filters, keeps them in the address and leaves with one Back", async ({ page, served }) => {
  await page.goto("about:blank");
  await page.goto(served.url);
  await page.getByRole("checkbox", { name: "Error path" }).check();
  await expect(cards(page)).toHaveText(["Pay: the card is declined"]);
  await expect(page.getByRole("checkbox", { name: "#otp" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "#rejected" }).check();
  await page.getByRole("checkbox", { name: "#payment" }).check();
  await page.getByLabel("All of them").check();
  await expect(page).toHaveURL(/kind=unhappy.*tag=rejected&tag=payment&tagmode=all/);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Error path" })).toBeChecked();
  await page.getByRole("button", { name: "Remove the filter Error path" }).click();
  await expect(page.getByRole("checkbox", { name: "Error path" })).not.toBeChecked();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(cards(page)).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL("about:blank");
});

test("searches inside the flows, from any page", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  await page.keyboard.press("/");
  await page.keyboard.type("no reason");
  await expect(cards(page)).toHaveText(["Pay: the card is declined"]);
  await expect(page.locator("mark").first()).toHaveText("No");
  await page.getByRole("searchbox").fill("teleport");
  await expect(page.getByText("Not recorded")).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(cards(page)).toHaveCount(2);
});

test("shows a journey: what it is based on, its screens and where to tap", async ({
  page,
  served,
}) => {
  await page.goto(served.url);
  await page.getByRole("link", { name: /Pay: the card is declined/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay: the card is declined");
  for (const text of ["pay_later on", "Tap “Pay”", "No reason is given", "Nothing is charged."]) {
    await expect(page.getByRole("article")).toContainText(text);
  }
  await expect(page.getByRole("article")).toContainText("Unchanged since #2");
  // Only recorded on a phone in light, so there is nothing to pick.
  await expect(page.getByRole("button", { name: "Dark" })).toBeDisabled();
  await expect(page.getByRole("img", { name: "refused, screen 2" })).toBeVisible();
  await expect(page.locator(".hotspot")).toHaveCount(1);

  await page.getByRole("link", { name: "#payment" }).click();
  await expect(page.getByRole("checkbox", { name: "#payment" })).toBeChecked();
});

test("goes through the versions and variants of a flow", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  const article = page.getByRole("article");
  await expect(article).toContainText("1 screen changed since #1, by Robin: A green home");
  await expect(article.getByText("Changed", { exact: true })).toHaveCount(1);
  await expect(article).toContainText("2 of 2");

  await page.getByRole("button", { name: "Older version" }).click();
  await expect(article).toContainText("1 of 2");
  await expect(page).toHaveURL(/version=[0-9a-f]{10}/);
  await expect(article.getByText("Changed", { exact: true })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Version" }).selectOption({ index: 0 });
  await expect(page).not.toHaveURL(/version=/);

  await page.getByText("Dark", { exact: true }).click();
  await expect(page).toHaveURL(/variant=phone-dark/);
  await expect(article).toContainText("Unchanged since #1");
});

test("does what every key says, also when the page can't keep up", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  await page.route("**/data/objects/*.json", async (route) => {
    await new Promise((done) => setTimeout(done, 200));
    await route.continue();
  });
  // Older, to the tablet and back, to dark: four pages, none of them there when the next key comes.
  for (const key of ["[", "1", "1", "2"]) await page.keyboard.press(key);
  await expect(page).toHaveURL(/variant=phone-dark/);
  await expect(page.getByRole("article")).toContainText("Unchanged since #1");
});

test("keeps the size and theme someone picked, from flow to flow", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  await page.getByRole("button", { name: "Large tablet" }).click();
  await expect(page).toHaveURL(/variant=tablet/);
  // The next flow is only recorded on a phone. That doesn't make anybody pick the phone.
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay: the card is declined");
  await expect(page).not.toHaveURL(/variant=/);
  await page.keyboard.press("k");
  await expect(page).toHaveURL(/variant=tablet/);

  await page.goto(served.url);
  await page.reload();
  await page.getByRole("link", { name: /^Sign in/ }).click();
  await expect(page).toHaveURL(/variant=tablet/);
  // An address says what it shows, whatever was picked.
  await page.goto(`${served.url}#/flow/account/sign_in?variant=phone-dark`);
  await expect(page.getByRole("button", { name: "Dark", pressed: true })).toBeVisible();
  await page.goto(served.url);
  await page.getByRole("link", { name: /^Sign in/ }).click();
  await expect(page).toHaveURL(/variant=tablet/);
});

test("switches each way a flow is recorded on its own", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in?variant=phone-dark`);
  const screen = page.getByRole("group", { name: "Screen" });
  const theme = page.getByRole("group", { name: "Theme" });
  await expect(screen.getByRole("button", { name: "Phone", pressed: true })).toBeVisible();
  await expect(theme.getByRole("button", { name: "Dark", pressed: true })).toBeVisible();
  await expect(screen).toContainText("60 × 130");
  // A dark tablet isn't recorded: the page says so, and neither control changes the other.
  await expect(screen.getByRole("button", { name: "Large tablet" })).toBeDisabled();
  await expect(page.getByRole("main")).toContainText(
    "Large tablet isn't recorded together with Dark.",
  );
  await theme.getByText("Light").click();
  await screen.getByText("Large tablet").click();
  await expect(page).toHaveURL(/variant=tablet/);
  await expect(theme.getByRole("button", { name: "Light", pressed: true })).toBeVisible();
  await expect(theme.getByRole("button", { name: "Dark" })).toBeDisabled();
  await expect(screen).toContainText("120 × 160");
});

test("walks through a journey by doing what the user does", async ({ page, served }) => {
  await page.goto(served.url);
  await page.getByRole("link", { name: /Pay: the card is declined/ }).click();
  await page.getByRole("button", { name: "Walk through" }).click();
  const walk = page.getByRole("dialog", { name: /Walk through/ });
  await expect(walk.getByRole("heading", { level: 3 })).toHaveText("Cart");
  await expect(page).toHaveURL(/step=1/);

  // The screen is shown as it is. A click that misses shows for a moment where to act.
  const place = walk.locator(".hotspot");
  const border = (): Promise<string> =>
    place.evaluate((element) => getComputedStyle(element).borderTopColor);
  const hidden = "rgba(0, 0, 0, 0)";
  expect(await border()).toBe(hidden);
  await walk.getByRole("button", { name: "Show where to act" }).click({ position: { x: 5, y: 5 } });
  await expect(place).toHaveClass(/hotspot-flash/);
  await expect.poll(border).not.toBe(hidden);
  await expect(place).not.toHaveClass(/hotspot-flash/);
  await expect.poll(border).toBe(hidden);
  // The action beside it points at the place, and so does the mouse.
  const action = walk.getByRole("region", { name: "Action" }).getByRole("button");
  await action.hover();
  await expect.poll(border).not.toBe(hidden);
  await place.hover();
  await expect.poll(border).not.toBe(hidden);
  await place.click();
  await expect(walk).toContainText("Screen 2 of 2");
  await expect(walk).toContainText("Known issue: No reason is given");
  await expect(walk).toContainText("Nothing is charged.");

  // The address is enough to come back to this screen.
  await page.reload();
  await expect(walk).toContainText("Screen 2 of 2");
  await walk.getByRole("button", { name: "Previous" }).click();
  await walk.getByRole("button", { name: "Tap “Pay”" }).click();
  await expect(walk).toContainText("Screen 2 of 2");
  await walk.getByRole("button", { name: "Close" }).click();
  await expect(walk).toHaveCount(0);
  await expect(page).not.toHaveURL(/step=/);
  await page.goBack();
  await expect(cards(page)).toHaveCount(2);
});

const pressing =
  (page: Page) =>
  async (...keys: string[]): Promise<void> => {
    for (const key of keys) await page.keyboard.press(key);
  };

test("can be used without a mouse", async ({ page, served }) => {
  const press = pressing(page);
  await page.goto(served.url);
  await expect(cards(page)).toHaveCount(2);
  await press("/");
  await page.keyboard.type("sign");
  await expect(cards(page)).toHaveCount(1);
  // The letters went into the search instead of doing something.
  await expect(page.getByRole("searchbox")).toHaveValue("sign");
  await press("Enter", "Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");

  await press("2");
  await expect(page).toHaveURL(/variant=phone-dark/);
  await expect(page.getByRole("button", { name: "Dark", pressed: true })).toBeVisible();
  // Only the phone is recorded in dark, so there is no next screen: the first press does nothing.
  await press("1", "2");
  await expect(page).not.toHaveURL(/variant=/);
  await press("1");
  await expect(page).toHaveURL(/variant=tablet/);
  await press("1");
  await expect(page).not.toHaveURL(/variant=/);
  await press("[");
  await expect(page).toHaveURL(/version=/);
  await press("]");
  await expect(page).not.toHaveURL(/version=/);

  // The second screen, walked through from there, and back to it.
  await press("ArrowRight", "ArrowRight", "Space");
  const walk = page.getByRole("dialog", { name: /Walk through/ });
  await expect(walk).toContainText("Screen 2 of 2");
  await press("ArrowLeft");
  await expect(walk).toContainText("Screen 1 of 2");
  await press("Space");
  await expect(walk).toContainText("Screen 2 of 2");
  // The same screen in the version before.
  await press("[");
  await expect(walk).toContainText("at #1");
  await press("]", "Shift+Space", "Escape");
  await expect(walk).toHaveCount(0);
  await expect(page.getByRole("link", { name: "empty form, screen 1" })).toBeFocused();

  // Back where it started: the same search, on the same flow.
  await press("Escape");
  await expect(page.getByRole("searchbox")).toHaveValue("sign");
  await expect(page.getByRole("link", { name: /Sign in/ })).toBeFocused();
  await press("Alt+Shift+F");
  await expect(cards(page)).toHaveCount(2);
  await press("j", "Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay: the card is declined");
  await press("k");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
});

test("looks into flows from the list and comes back to it", async ({ page, served }) => {
  const press = pressing(page);
  await page.goto(served.url);
  await expect(cards(page)).toHaveCount(2);
  await press("ArrowDown", "Space");
  const walk = page.getByRole("dialog", { name: /Walk through/ });
  await expect(walk).toContainText("Sign in");
  await press("j");
  await expect(walk).toContainText("Pay: the card is declined");
  await press("Escape");
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Pay: the card/ })).toBeFocused();

  // Left with the browser instead, the next Escape closes only the walk.
  await press("Space");
  await expect(walk).toBeVisible();
  await page.goBack();
  await expect(cards(page)).toHaveCount(2);
  await press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await press("Space");
  await expect(walk).toBeVisible();
  await press("Escape");
  await expect(walk).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pay: the card is declined");
});

test("filters from the keyboard", async ({ page, served }) => {
  const press = pressing(page);
  await page.goto(served.url);
  await expect(cards(page)).toHaveCount(2);
  await press("f", "ArrowDown", "Space");
  await expect(page.getByRole("checkbox", { name: "Error path" })).toBeChecked();
  await expect(cards(page)).toHaveCount(1);
  await press("Escape", "Shift+F");
  await expect(cards(page)).toHaveCount(2);
  // From inside the filters the arrows to the sides still go to the flows.
  await press("f", "ArrowRight");
  await expect(page.getByRole("link", { name: /Sign in/ })).toBeFocused();
});

test("a control that has the focus leaves the shortcuts alone", async ({ page, served }) => {
  const press = pressing(page);
  await page.goto(`${served.url}#/flow/account/sign_in`);
  const first = page.getByRole("link", { name: "empty form, screen 1" });
  const second = page.getByRole("link", { name: "home, screen 2" });
  const tablet = page.getByRole("button", { name: "Large tablet" });
  const walk = page.getByRole("dialog", { name: /Walk through/ });

  // Clicked with the mouse.
  await tablet.click();
  await expect(page).toHaveURL(/variant=tablet/);
  await press("ArrowRight");
  await expect(first).toBeFocused();
  await expect(page).toHaveURL(/variant=tablet/);
  await tablet.click();
  await expect(tablet).not.toBeFocused();
  await press("Space");
  await expect(walk).toBeVisible();
  await walk.getByRole("button", { name: "Phone" }).click();
  await press("ArrowRight");
  await expect(walk).toContainText("Screen 2 of 2");
  await press("Escape");

  // A version picked from the list.
  const versions = page.getByRole("combobox", { name: "Version" });
  await versions.click();
  await versions.selectOption({ index: 1 });
  await expect(page).toHaveURL(/version=/);
  await press("]");
  await expect(page).not.toHaveURL(/version=/);

  // Reached with the keyboard it keeps the focus, but only the keys it can't do without.
  await tablet.focus();
  await press("ArrowRight");
  await expect(first).toBeFocused();
  await press("ArrowRight");
  await expect(second).toBeFocused();
  await tablet.focus();
  await press("Space");
  await expect(page).toHaveURL(/variant=tablet/);
  await expect(walk).toHaveCount(0);
  await expect(tablet).toBeFocused();
});

test("lists the shortcuts, which can be switched off", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/sign_in`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  for (const text of [
    "Walk through it, from the screen you are at",
    "Screen: the next one",
    "Search, from any page",
  ]) {
    await expect(help).toContainText(text);
  }
  await expect(help.getByRole("heading", { level: 3 }).first()).toHaveText("This flow");
  // Under the help nothing else works.
  await page.keyboard.press("2");
  await expect(page).not.toHaveURL(/variant=/);
  await help.getByLabel("Letters and numbers work as shortcuts").uncheck();
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
  await page.keyboard.press("2");
  await page.reload();
  await page.keyboard.press("2");
  await expect(page).not.toHaveURL(/variant=/);
  await page.getByRole("button", { name: "Shortcuts" }).click();
  await expect(help).toBeVisible();
});

test("says when a flow was removed", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/welcome`);
  await expect(page.getByRole("article")).toContainText("removed in #3 (No more welcome)");
});

test("explains what can't be shown", async ({ page, served }) => {
  await page.goto(`${served.url}#/flow/account/nothing`);
  await expect(page.getByRole("heading", { name: "This doesn’t exist" })).toBeVisible();

  const answer = (status: number, body: string) =>
    page.route("**/data/index/main.json", (route) => route.fulfill({ status, body }));
  await answer(404, "{}");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Nothing is recorded yet" })).toBeVisible();
  await answer(200, '{"schema":3}');
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /doesn't follow the format/ })).toBeVisible();
  await expect(page.getByRole("listitem")).toContainText("upgrade it");
});

test("remembers the width of the filters, which the keyboard can change", async ({
  page,
  served,
}) => {
  await page.goto(served.url);
  const grip = page.getByRole("separator", { name: "Width of the filters" });
  await grip.focus();
  await page.keyboard.press("ArrowRight");
  await expect(grip).toHaveAttribute("aria-valuenow", "272");
  await page.reload();
  await expect(grip).toHaveAttribute("aria-valuenow", "272");
  await grip.dblclick();
  await expect(grip).toHaveAttribute("aria-valuenow", "256");
});

test("puts the filters behind a button on a phone", async ({ page, served }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(served.url);
  await expect(page.getByRole("checkbox", { name: "Error path" })).toBeHidden();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("checkbox", { name: "Error path" }).check();
  await expect(cards(page)).toHaveCount(1);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(wide).toBe(false);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no accessibility problems in ${colorScheme}`, async ({ page, served }) => {
    await page.emulateMedia({ colorScheme });
    const flow = "#/flow/checkout/payment_declined";
    const compared = "#/pull-4/flow/account/sign_in?compare=";
    for (const path of [
      "#/",
      "#/flow/account/sign_in",
      flow,
      `${flow}?step=1`,
      "#/changes",
      "#/pull-4/changes",
      `${compared}side&same=yes`,
      `${compared}slider`,
      `${compared}highlight`,
    ]) {
      await page.goto(served.url + path);
      await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
      if (path === "#/pull-4/changes") await page.getByText(/^Details/).click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
    }
    for (const [key, name] of [
      ["?", "Keyboard shortcuts"],
      ["p", "Pull requests"],
    ] as const) {
      await page.keyboard.press(key);
      await expect(page.getByRole("dialog", { name })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
      await page.keyboard.press("Escape");
    }
  });
}
