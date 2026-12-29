import { AxeBuilder } from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import { serve } from "../scripts/serve.ts";
import { address, github } from "../scripts/site.ts";

const test = base.extend<{ problems: string[] }, { url: string }>({
  url: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs from here
    async ({}, use) => {
      const { url, server } = await serve(0);
      await use(url);
      server.close();
    },
    { scope: "worker" },
  ],
  // What the policy of the page refuses is said in the console.
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (said) => said.type() === "error" && problems.push(said.text()));
      page.on("pageerror", (error) => problems.push(String(error)));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

test("gives an agent its line, and the guide that is in it", async ({ page, url, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  await page.getByRole("button", { name: "Copy" }).first().click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const line = await page.evaluate(() => navigator.clipboard.readText());
  expect(line).toBe(`Read ${address}/agents.md and add Golden Flows to this app.`);
  for (const file of ["agents.md", "instructions.md", "llms.txt"]) {
    const answer = await page.request.get(url + file);
    expect(answer.ok(), file).toBe(true);
    expect(await answer.text(), file).not.toMatch(/__[A-Z]+__/);
  }
});

test("copies only the commands to host it", async ({ page, url, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url);
  await page.locator(".terminal").getByRole("button").click();
  const lines = (await page.evaluate(() => navigator.clipboard.readText())).split("\n");
  expect(lines[0]).toBe("gcloud auth login");
  expect(lines.at(-1)).toBe("npx goldenflows host deploy");
  expect(lines.some((text) => text.startsWith("#") || text === "")).toBe(false);
});

test("walks through a journey, with the line that made each screen", async ({ page, url }) => {
  await page.goto(url);
  const player = page.locator("[data-player]");
  await expect(player).toContainText("1 of 5");
  await player.locator(".now .phone").click();
  await expect(player).toContainText("2 of 5");
  await expect(page.locator("[data-line].now")).toContainText("flow.step('product')");
  for (let left = 3; left > 0; left--) {
    await player.getByRole("button", { name: "Next screen" }).click();
  }
  await expect(page.locator("[data-line].now")).toContainText("flow.step('paid')");
  await player.getByRole("button", { name: "Start again" }).click();
  await expect(player).toContainText("1 of 5");
});

test("opens the demo at the report it shows", async ({ page, url }) => {
  await page.goto(url);
  await page.getByRole("link", { name: "Open this report in the demo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Warmer words in the shop");
  await expect(page.getByRole("heading", { name: /^Not expected/ })).toContainText("4");
  // The same one that is on GitHub.
  await expect(page.locator(`a[href="${github}/pull/6"]`).first()).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`can be read by everybody, ${colorScheme}, also on a small phone`, async ({ page, url }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(url);
    const wider = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wider).toBeLessThanOrEqual(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

test("every link inside it leads somewhere", async ({ page, url }) => {
  await page.goto(url);
  const links = await page
    .locator('a[href^="/"], a[href^="#"]')
    .evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
  for (const link of new Set(links)) {
    if (link.startsWith("#")) await expect(page.locator(link)).toHaveCount(1);
    else expect((await page.request.get(new URL(link, url).href)).ok(), link).toBe(true);
  }
});

test("is never an old one, and what can't change is kept", async ({ page, url }) => {
  const kept = async (path: string) =>
    (await page.request.get(url + path)).headers()["cache-control"] ?? "";
  for (const path of ["", "agents.md", "demo/", "demo/data/index/pulls.json"]) {
    expect(await kept(path), path).toBe("no-cache");
  }
  await page.goto(url);
  const picture = await page.locator('img[src^="/pictures/"]').first().getAttribute("src");
  expect(await kept(picture?.slice(1) ?? "")).toContain("immutable");
});
