import { BucketStore, FolderStore, KeptStore, SiteStore, type Store } from "@goldenflows/store";
import { afterEach, expect, it, vi } from "vitest";
import { openStore, storeAddress } from "../src/open_store.ts";

afterEach(() => vi.unstubAllEnvs());

const site = "https://flows.example/shop/";

it("goes to the site of the project when there is a key, and else stays on this computer", () => {
  vi.stubEnv("GOLDENFLOWS_API_KEY", undefined);
  expect(storeAddress({ site }, undefined)).toBeUndefined();
  expect(storeAddress({ site, store: "elsewhere" }, undefined)).toBe("elsewhere");
  vi.stubEnv("GOLDENFLOWS_API_KEY", "gfk_a");
  expect(storeAddress({ site, store: "elsewhere" }, undefined)).toBe(site);
  expect(storeAddress({ site }, "asked")).toBe("asked");
  // As it was called before 0.3.
  vi.stubEnv("GOLDENFLOWS_API_KEY", undefined);
  vi.stubEnv("GOLDEN_FLOWS_API_KEY", "gfk_a");
  expect(storeAddress({ site }, undefined)).toBe(site);
  vi.stubEnv("GOLDEN_FLOWS_API_KEY", undefined);
});

it("doesn't publish to a folder that is gone after a workflow", () => {
  vi.stubEnv("GOLDENFLOWS_API_KEY", "");
  expect(() => storeAddress({ site }, undefined)).toThrow("GOLDENFLOWS_API_KEY");
  vi.stubEnv("GOLDENFLOWS_API_KEY", "gfk_a");
  expect(() => storeAddress({}, undefined)).toThrow('has no "site"');
});

/** What is behind a store that keeps what never changes. */
const far = (store: Store): Store | undefined =>
  store instanceof KeptStore ? store.base : undefined;

it("opens what the address is", () => {
  vi.stubEnv("GOLDENFLOWS_API_KEY", undefined);
  expect(openStore("/", "a/folder")).toBeInstanceOf(FolderStore);
  expect(far(openStore("/", "gs://flows/shop"))).toBeInstanceOf(BucketStore);
  expect(() => openStore("/", site)).toThrow("needs a key in GOLDENFLOWS_API_KEY");
  vi.stubEnv("GOLDENFLOWS_API_KEY", " gfk_a\n");
  expect(far(openStore("/", site))).toBeInstanceOf(SiteStore);
});
