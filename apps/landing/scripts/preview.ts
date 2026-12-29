// Takes the picture that goes with a link to the page. Build the page first.
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { serve } from "./serve.ts";

const { url, server } = await serve(0);
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  colorScheme: "light",
});
await page.goto(url, { waitUntil: "networkidle" });
await page.screenshot({ path: fileURLToPath(new URL("../src/preview.png", import.meta.url)) });
await browser.close();
server.close();
