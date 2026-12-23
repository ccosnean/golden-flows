import type { Site } from "../scripts/site.ts";

/** Firebase never reaches the cloud for a project that starts with demo-. */
export const site: Site = {
  title: "Corner Shop flows",
  project: "demo-golden-flows",
  site: "demo-golden-flows",
  region: "europe-west1",
  bucket: "demo-golden-flows.appspot.com",
  domains: ["example.com"],
  web: { apiKey: "not-a-key", authDomain: "demo-golden-flows.firebaseapp.com" },
};
