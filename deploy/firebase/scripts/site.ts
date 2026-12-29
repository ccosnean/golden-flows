// Turns the settings of a site into the folder `firebase deploy` takes: Hosting, one function, and
// rules that keep everybody else out of the bucket.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LoginSettings, Settings } from "@goldenflows/gateway/settings";

export interface Site {
  /** What the sign-in page calls it. */
  readonly title: string;
  /** The Firebase project. */
  readonly project: string;
  /** The Hosting site in it. */
  readonly site: string;
  /** Where the function runs. Close to the bucket. */
  readonly region: string;
  readonly bucket: string;
  readonly web: LoginSettings["web"];
}

/** What `firebase deploy` has to bring. Without the rules, others than the function could get in. */
export const DEPLOYED = "hosting,functions,firestore,storage";

const patterns = {
  title: /^[^<>]+$/,
  project: /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
  site: /^[a-z0-9-]{4,30}$/,
  region: /^[a-z]+-[a-z]+\d+$/,
  bucket: /^[a-z0-9][a-z0-9._-]+[a-z0-9]$/,
};
const host = /^[a-z0-9-]+(\.[a-z0-9-]+)*(:\d+)?$/;

/** The settings in a file, or an error that names everything that is wrong with them. */
export function readSite(file: string): Site {
  if (!existsSync(file)) {
    throw new Error(
      `There is no ${file}. Run this in the folder where you ran setup, or run setup again: it writes it.`,
    );
  }
  const site = JSON.parse(readFileSync(file, "utf8")) as Partial<Site>;
  const wrong = Object.entries(patterns).flatMap(([name, pattern]) => {
    const value = site[name as keyof typeof patterns];
    return typeof value === "string" && pattern.test(value) ? [] : [name];
  });
  if ("domains" in site) {
    throw new Error(
      `${file} has domains, which nothing reads any more. Take them out, and add a rule such as ` +
        "*@example.com to the collection access in Firestore: see README.md.",
    );
  }
  const { web } = site;
  if (typeof web?.apiKey !== "string" || web.apiKey === "") wrong.push("web.apiKey");
  if (typeof web?.authDomain !== "string" || !host.test(web.authDomain))
    wrong.push("web.authDomain");
  if (wrong.length > 0) throw new Error(`${file} is not right: ${wrong.join(", ")}`);
  return site as Site;
}

/** What the sign-in page may load and reach. Google's own script opens its window. */
export function loginPolicy({ web }: Pick<Site, "web">, emulator?: string): string {
  const google = ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"];
  return [
    "default-src 'none'",
    "script-src 'self' https://apis.google.com",
    "style-src 'self'",
    `connect-src 'self' ${(emulator ? [emulator] : google).join(" ")}`,
    `frame-src ${emulator ?? `https://${web.authDomain}`}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** The function as this repo builds it. */
const built = (): string =>
  join(dirname(fileURLToPath(import.meta.resolve("@goldenflows/gateway/package.json"))), "dist");

/** Writes the folder, in the place of the one before. */
export function prepare(site: Site, out: string, emulator?: string, gateway = built()): void {
  if (!existsSync(gateway)) throw new Error("Build the gateway first: pnpm build");
  rmSync(out, { recursive: true, force: true });
  const functions = join(out, "functions");
  mkdirSync(join(out, "public"), { recursive: true });
  cpSync(gateway, functions, { recursive: true });

  const settings: Settings = {
    title: site.title,
    project: site.project,
    bucket: site.bucket,
    region: site.region,
    loginPolicy: loginPolicy(site, emulator),
  };
  writeJson(join(functions, "settings.json"), settings);
  const login: LoginSettings = {
    web: site.web,
    ...(emulator && { emulator }),
  };
  const page = join(functions, "login/page.html");
  writeFileSync(
    page,
    readFileSync(page, "utf8")
      .replaceAll("__TITLE__", () => site.title.replaceAll("&", "&amp;"))
      .replace('"__SETTINGS__"', () => JSON.stringify(login).replaceAll("<", "\\u003c")),
  );

  // Nothing here is a flow: this is the only file Hosting gives out by itself.
  writeFileSync(join(out, "public/robots.txt"), "User-agent: *\nDisallow: /\n");
  writeFileSync(
    join(out, "storage.rules"),
    `rules_version = "2";
// Only the function reads the bucket, and it doesn't go by these rules.
service firebase.storage {
  match /b/{bucket}/o {
    match /{file=**} {
      allow read, write: if false;
    }
  }
}
`,
  );
  writeFileSync(
    join(out, "firestore.rules"),
    `rules_version = "2";
// Only the function reads who may sign in, and it doesn't go by these rules. Owners use the console.
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
`,
  );
  writeJson(join(out, "firebase.json"), {
    hosting: {
      site: site.site,
      public: "public",
      rewrites: [{ source: "**", function: { functionId: "site", region: site.region } }],
    },
    // Sites that run already know their function by this name. Another one would leave the old one there.
    functions: [{ source: "functions", codebase: "golden-flows", ignore: ["node_modules"] }],
    // The emulator has one set of rules for every bucket, and wants it written that way.
    storage: emulator
      ? { rules: "storage.rules" }
      : [{ bucket: site.bucket, rules: "storage.rules" }],
    firestore: { rules: "firestore.rules" },
    emulators: {
      hosting: { port: 5400 },
      functions: { port: 5401 },
      auth: { port: 5402 },
      storage: { port: 5403 },
      hub: { port: 5404 },
      logging: { port: 5405 },
      eventarc: { port: 5406 },
      tasks: { port: 5407 },
      firestore: { port: 5408 },
      ui: { enabled: false },
      singleProjectMode: true,
    },
  });
}

const writeJson = (file: string, value: unknown): void =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
