import type { Site } from "../scripts/site.ts";

/** Firebase never reaches the cloud for a project that starts with demo-. */
export const site: Site = {
  title: "Corner Shop flows",
  project: "demo-goldenflows",
  site: "demo-goldenflows",
  region: "europe-west1",
  bucket: "demo-goldenflows.appspot.com",
  web: { apiKey: "not-a-key", authDomain: "demo-goldenflows.firebaseapp.com" },
};
