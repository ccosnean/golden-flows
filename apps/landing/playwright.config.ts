import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  forbidOnly: process.env["CI"] !== undefined,
  reporter: "line",
  outputDir: "node_modules/.playwright",
  use: { ...devices["Desktop Chrome"], locale: "en-GB", trace: "retain-on-failure" },
});
