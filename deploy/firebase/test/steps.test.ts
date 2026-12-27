import { expect, it } from "vitest";
import type { Site } from "../scripts/site.ts";
import { setUp, type Tools, type Wanted } from "../scripts/steps.ts";
import { site } from "./sample_site.ts";

const wanted: Wanted = {
  project: "my-flows",
  region: "europe-west1",
  bucket: "my-flows-bucket",
  site: "my-site",
  title: "Our flows",
  supportEmail: "owner@example.com",
  allow: ["*@Example.com", "robin@example.org"],
  owners: ["Kit@example.com"],
};
const account = "serviceAccount:42-compute@developer.gserviceaccount.com";

/** A stand-in for Google Cloud: it has only what was made in it. */
function cloud({ billing = "True", database = "FIRESTORE_NATIVE" } = {}) {
  const has = new Set<string>();
  const made: string[] = [];
  const said: string[] = [];
  let saved: Site | undefined;
  let domains = ["localhost"];
  const there = (what: string, answer = ""): string => {
    if (!has.has(what)) throw new Error(`${what} is not there`);
    return answer;
  };
  const make = (what: string): string => {
    has.add(what);
    made.push(what);
    return "";
  };
  const policy = (place: string): string =>
    JSON.stringify({
      bindings: [...has]
        .filter((one) => one.startsWith(`${place} `))
        .map((one) => ({ role: one.slice(place.length + 1), members: [account] })),
    });
  const role = (args: string[]): string => {
    expect(args[args.indexOf("--member") + 1]).toBe(account);
    return args[args.indexOf("--role") + 1] ?? "";
  };

  const run: Tools["run"] = async (tool, ...args) => {
    const line = `${tool} ${args.join(" ")}`;
    if (line.startsWith("gcloud projects describe")) return "42\n";
    if (line.startsWith("gcloud billing")) return `${billing}\n`;
    if (line.startsWith("gcloud services list")) {
      return has.has("services") ? args.join(" ") && services.join("\n") : "";
    }
    if (line.startsWith("gcloud services enable")) {
      services.push(...args.filter((one) => one.endsWith(".googleapis.com")));
      return make("services");
    }
    if (line.startsWith("firebase apps:list")) {
      there("firebase");
      return JSON.stringify({ result: has.has("app") ? [{ appId: "1:42:web" }] : [] });
    }
    if (line.startsWith("firebase projects:addfirebase")) return make("firebase");
    if (line.startsWith("firebase apps:create")) return make("app");
    if (line.startsWith("firebase apps:sdkconfig WEB 1:42:web")) {
      const sdkConfig = { apiKey: "key", authDomain: "my-flows.firebaseapp.com", appId: "x" };
      return JSON.stringify({ result: { sdkConfig } });
    }
    if (line.startsWith("firebase hosting:sites:get my-site")) return there("site");
    if (line.startsWith("firebase hosting:sites:create my-site")) return make("site");
    if (line.includes("soft_delete_policy")) {
      return there("bucket", has.has("no copies") ? "\n" : "604800\n");
    }
    if (line.startsWith("gcloud storage buckets describe")) return there("bucket");
    if (line.startsWith("gcloud storage buckets update")) {
      expect(args).toContain("--clear-soft-delete");
      return make("no copies");
    }
    if (line.startsWith("gcloud storage buckets create")) {
      expect(args).toContain("--public-access-prevention");
      return make("bucket");
    }
    if (line.startsWith("gcloud firestore databases describe")) return there("database", database);
    if (line.startsWith("gcloud firestore databases create")) return make("database");
    if (line.startsWith("gcloud storage buckets get-iam-policy")) return policy("bucket");
    if (line.startsWith("gcloud storage buckets add-iam")) return make(`bucket ${role(args)}`);
    if (line.startsWith("gcloud projects get-iam-policy")) return policy("project");
    if (line.startsWith("gcloud projects add-iam")) return make(`project ${role(args)}`);
    throw new Error(`Nobody expected: ${line}`);
  };
  const services: string[] = [];
  const tools: Tools = {
    run,
    ask: async (method, url, body) => {
      const { pathname } = new URL(url);
      if (pathname.endsWith("/google.com")) return { enabled: has.has("google") };
      if (pathname.endsWith("/config")) {
        if (method === "GET") return { authorizedDomains: domains };
        domains = (body as { authorizedDomains: string[] }).authorizedDomains;
        return make("domains");
      }
      if (pathname.startsWith("/v1beta/projects/my-flows/buckets/my-flows-bucket")) {
        there("bucket");
        if (method === "GET") return there("link");
        expect(pathname).toMatch(/:addFirebase$/);
        return make("link");
      }
      const rule = decodeURIComponent(pathname.split("/").slice(-2).join("/"));
      return method === "GET" ? there(rule) : make(rule);
    },
    turnOnGoogle: async (asked) => {
      expect(asked).toBe(wanted);
      make("google");
    },
    readSite: () => saved,
    writeSite: (written) => {
      saved = written;
    },
    say: (line) => said.push(line),
  };
  return { tools, has, made, said, site: () => saved, domains: () => domains };
}

it("without a yes, it says what is missing and changes nothing", async () => {
  const { tools, made, said, site: written } = cloud();
  expect(await setUp(wanted, tools, false)).toBe(said.length);
  expect(said.every((line) => line.startsWith("+ "))).toBe(true);
  expect(made).toEqual([]);
  expect(written()).toBeUndefined();
});

it("makes everything once, and nothing the second time", async () => {
  const { tools, made, said, site: written, domains } = cloud();
  await setUp(wanted, tools, true);
  expect(made).toEqual([
    "services",
    "firebase",
    "app",
    "site",
    "bucket",
    "no copies",
    "link",
    "database",
    "bucket roles/storage.objectUser",
    "project roles/firebaseauth.admin",
    "project roles/datastore.user",
    "google",
    "domains",
    "access/*@example.com",
    "access/robin@example.org",
    "owners/kit@example.com",
  ]);
  expect(domains()).toEqual(["localhost", "my-site.web.app"]);
  expect(written()).toEqual({
    title: "Our flows",
    project: "my-flows",
    site: "my-site",
    region: "europe-west1",
    bucket: "my-flows-bucket",
    web: { apiKey: "key", authDomain: "my-flows.firebaseapp.com" },
  });
  const before = made.length;
  said.length = 0;
  expect(await setUp(wanted, tools, true)).toBe(0);
  expect(made).toHaveLength(before);
  expect(said.every((line) => line.startsWith("✓ "))).toBe(true);
});

it("stops before anything is made when it can't work", async () => {
  const poor = cloud({ billing: "False" });
  await expect(setUp(wanted, poor.tools, true)).rejects.toThrow("no billing account");
  const { tools, made } = cloud();
  await expect(setUp({ ...wanted, allow: ["*"] }, tools, true)).rejects.toThrow("Not a rule: *");
  await expect(setUp({ ...wanted, owners: ["*@example.com"] }, tools, true)).rejects.toThrow(
    "Not an owner: *@example.com",
  );
  const other = { ...tools, readSite: () => site };
  await expect(setUp(wanted, other, true)).rejects.toThrow("Move it away first");
  expect([...made, ...poor.made]).toEqual([]);
});

it("refuses a database that can't hold rules, and says where it stopped", async () => {
  const old = cloud({ database: "DATASTORE_MODE" });
  old.has.add("database");
  await expect(setUp(wanted, old.tools, false)).rejects.toThrow("Use another project");
  const { tools } = cloud();
  const failing = { ...tools, turnOnGoogle: () => Promise.reject(new Error("no")) };
  await expect(setUp(wanted, failing, true)).rejects.toThrow(/^Sign-in with Google: no\nWhat is/);
});
