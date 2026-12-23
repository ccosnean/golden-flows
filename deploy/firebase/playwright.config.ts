import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // They share one site.
  workers: 1,
  forbidOnly: process.env["CI"] !== undefined,
  reporter: "line",
  outputDir: "node_modules/.playwright",
  use: {
    ...devices["Desktop Chrome"],
    locale: "en-GB",
    trace: "retain-on-failure",
    baseURL: "http://127.0.0.1:5400",
  },
});
