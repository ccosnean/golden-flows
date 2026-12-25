// Everything a Firebase project needs before the site can be deployed to it. Every step first looks
// whether it is done, so running it again does only what is missing. It never deletes or replaces.
import { readRule } from "@golden-flows/gateway/rules";
import type { Site } from "./site.ts";

export interface Tools {
  /** Runs `gcloud` or `firebase` and returns what it prints, or throws with what went wrong. */
  readonly run: (tool: "gcloud" | "firebase", ...args: string[]) => Promise<string>;
  /** Asks one of Google's own addresses, as whoever is signed in to gcloud. */
  readonly ask: (method: "GET" | "PATCH", url: string, body?: object) => Promise<unknown>;
  /** Turns on sign-in with Google. */
  readonly turnOnGoogle: (project: string, supportEmail: string) => Promise<void>;
  readonly readSite: () => Site | undefined;
  readonly writeSite: (site: Site) => void;
  readonly say: (line: string) => void;
}

export interface Wanted {
  readonly project: string;
  readonly region: string;
  readonly bucket: string;
  readonly site: string;
  readonly title: string;
  /** Google shows it to whoever signs in. It has to be the account that runs this, or its group. */
  readonly supportEmail: string;
  /** Who may sign in: `*@example.com`, `robin@example.org`. */
  readonly allow: readonly string[];
}

class WrongDatabase extends Error {}

interface Step {
  readonly title: string;
  readonly isDone: () => Promise<boolean>;
  readonly make: () => Promise<unknown>;
}

const services = ["firebase", "compute", "firestore", "identitytoolkit", "storage"].map(
  (name) => `${name}.googleapis.com`,
);

/** Does what is missing, or only says what that is. Returns how many steps were missing. */
export async function setUp(wanted: Wanted, tools: Tools, change: boolean): Promise<number> {
  const { project, region, bucket, site, title, supportEmail, allow } = wanted;
  const { run, ask, say } = tools;
  const wrong = allow.filter((rule) => readRule(rule) === undefined);
  if (wrong.length > 0) {
    throw new Error(`Not a rule: ${wrong.join(", ")}. Write *@example.com or robin@example.com.`);
  }
  const before = tools.readSite();
  if (before !== undefined && before.project !== project) {
    throw new Error(`site.json is about ${before.project}, not ${project}. Move it away first.`);
  }

  // These two have to work, or everything after them would look as if it were missing.
  const number = (
    await run("gcloud", "projects", "describe", project, "--format=value(projectNumber)")
  ).trim();
  const billing = await run(
    ...(["gcloud", "billing", "projects", "describe", project] as const),
    "--format=value(billingEnabled)",
  );
  if (billing.trim().toLowerCase() !== "true") {
    throw new Error(
      `${project} has no billing account, and a function needs one (the Blaze plan). That costs money, so ` +
        `do it yourself: https://console.firebase.google.com/project/${project}/usage/details`,
    );
  }

  const works = (asked: Promise<unknown>): Promise<boolean> =>
    asked.then(
      () => true,
      () => false,
    );
  const json = async <T>(...args: string[]): Promise<T> =>
    (JSON.parse(await run("firebase", ...args, "--project", project, "--json")) as { result: T })
      .result;
  const webApps = () => json<{ appId: string }[]>("apps:list", "WEB");
  const identity = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}`;
  const domainsOf = async (): Promise<string[]> =>
    ((await ask("GET", `${identity}/config`)) as { authorizedDomains?: string[] })
      .authorizedDomains ?? [];
  const address = `${site}.web.app`;
  const rules = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/access`;
  const account = `serviceAccount:${number}-compute@developer.gserviceaccount.com`;

  const mayDo = (role: string): Step => ({
    title: `The function has ${role}`,
    isDone: async () => {
      const policy = JSON.parse(
        await run("gcloud", "projects", "get-iam-policy", project, "--format=json"),
      ) as { bindings?: { role: string; members: string[]; condition?: unknown }[] };
      return (policy.bindings ?? []).some(
        (one) => one.role === role && !one.condition && one.members.includes(account),
      );
    },
    make: () =>
      run(
        ...(["gcloud", "projects", "add-iam-policy-binding", project] as const),
        ...["--member", account, "--role", role, "--condition=None", "--format=none"],
      ),
  });

  const steps: Step[] = [
    {
      title: `The services it uses: ${services.join(", ")}`,
      isDone: async () => {
        const on = await run(
          ...(["gcloud", "services", "list", "--enabled", "--project", project] as const),
          "--format=value(config.name)",
        );
        const names = new Set(on.split(/\s+/));
        return services.every((name) => names.has(name));
      },
      make: () => run("gcloud", "services", "enable", ...services, "--project", project),
    },
    {
      title: "Firebase, in the Google Cloud project",
      isDone: () => works(webApps()),
      make: () => run("firebase", "projects:addfirebase", project),
    },
    {
      title: "A web app, for the sign-in page",
      isDone: async () => (await webApps()).length > 0,
      make: () => run("firebase", "apps:create", "WEB", title, "--project", project),
    },
    {
      title: `The Hosting site ${address}`,
      isDone: () => works(run("firebase", "hosting:sites:get", site, "--project", project)),
      make: () => run("firebase", "hosting:sites:create", site, "--project", project),
    },
    {
      title: `The private bucket gs://${bucket}, in ${region}`,
      isDone: () => works(run("gcloud", "storage", "buckets", "describe", `gs://${bucket}`)),
      make: () =>
        run(
          ...(["gcloud", "storage", "buckets", "create", `gs://${bucket}`] as const),
          ...["--project", project, "--location", region],
          ...["--uniform-bucket-level-access", "--public-access-prevention"],
        ),
    },
    {
      title: `The Firestore database (default), in ${region}`,
      isDone: async () => {
        const type = await run(
          ...(["gcloud", "firestore", "databases", "describe"] as const),
          ...["--database=(default)", "--project", project, "--format=value(type)"],
        ).catch(() => undefined);
        if (type !== undefined && type.trim() !== "FIRESTORE_NATIVE") {
          throw new WrongDatabase(
            `The database (default) of ${project} is ${type.trim()}, and rules need FIRESTORE_NATIVE. ` +
              "Use another project.",
          );
        }
        return type !== undefined;
      },
      make: () =>
        run(
          ...(["gcloud", "firestore", "databases", "create"] as const),
          ...["--database=(default)", "--location", region, "--project", project],
        ),
    },
    {
      title: `The function reads gs://${bucket}`,
      isDone: async () => {
        const policy = JSON.parse(
          await run(
            ...(["gcloud", "storage", "buckets", "get-iam-policy", `gs://${bucket}`] as const),
            "--format=json",
          ),
        ) as { bindings?: { role: string; members: string[] }[] };
        return (policy.bindings ?? []).some(
          (one) => one.role === "roles/storage.objectViewer" && one.members.includes(account),
        );
      },
      make: () =>
        run(
          ...([
            "gcloud",
            "storage",
            "buckets",
            "add-iam-policy-binding",
            `gs://${bucket}`,
          ] as const),
          ...["--member", account, "--role", "roles/storage.objectViewer", "--format=none"],
        ),
    },
    mayDo("roles/firebaseauth.admin"),
    mayDo("roles/datastore.viewer"),
    {
      title: "Sign-in with Google",
      isDone: async () => {
        const google = (await ask("GET", `${identity}/defaultSupportedIdpConfigs/google.com`)) as {
          enabled?: boolean;
        };
        return google.enabled === true;
      },
      make: () => tools.turnOnGoogle(project, supportEmail),
    },
    {
      title: `Sign-in may be used at ${address}`,
      isDone: async () => (await domainsOf()).includes(address),
      make: async () =>
        ask("PATCH", `${identity}/config?updateMask=authorizedDomains`, {
          authorizedDomains: [...(await domainsOf()), address],
        }),
    },
    {
      title: "site.json",
      isDone: async () => tools.readSite() !== undefined,
      make: async () => {
        const [app] = await webApps();
        const { sdkConfig } = await json<{ sdkConfig: Site["web"] }>(
          ...["apps:sdkconfig", "WEB", app?.appId ?? ""],
        );
        const { apiKey, authDomain } = sdkConfig;
        tools.writeSite({ title, project, site, region, bucket, web: { apiKey, authDomain } });
      },
    },
    ...allow.map((text): Step => {
      const rule = readRule(text)?.text ?? text;
      const document = `${rules}/${encodeURIComponent(rule)}`;
      return {
        title: `The rule ${rule}`,
        isDone: () => works(ask("GET", document)),
        make: () => ask("PATCH", document, {}),
      };
    }),
  ];

  let missing = 0;
  for (const { title: what, isDone, make } of steps) {
    // A question about what isn't there yet can fail: then it is missing.
    if (await isDone().catch(isMissing)) {
      say(`✓ ${what}`);
      continue;
    }
    missing++;
    if (!change) {
      say(`+ ${what}`);
      continue;
    }
    say(`… ${what}`);
    await make().catch((error: Error) => {
      throw new Error(`${what}: ${error.message}\nWhat is done stays. Run this again to go on.`);
    });
  }
  return missing;
}

/** A database of the wrong kind stops everything. Any other failure means that it isn't there. */
function isMissing(error: Error): false {
  if (error instanceof WrongDatabase) throw error;
  return false;
}
