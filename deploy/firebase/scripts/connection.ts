// Lets a repository on GitHub publish to its own folder of the bucket, and to nothing else there. GitHub
// proves who it is by itself, so there is no key to keep.
import type { Ask } from "./ask.ts";
import { follow, type Step, Stop } from "./follow.ts";
import type { Site } from "./site.ts";

export interface ConnectionTools {
  /** Runs `gcloud` or `gh` and returns what it prints, or throws with what went wrong. */
  readonly run: (tool: "gcloud" | "gh", ...args: string[]) => Promise<string>;
  readonly ask: Ask;
  readonly say: (line: string) => void;
  /** A new account isn't known everywhere at once. */
  readonly pause: () => Promise<unknown>;
}

interface Binding {
  readonly role: string;
  readonly members: readonly string[];
  readonly condition?: { readonly title: string; readonly expression: string };
}

interface Policy {
  readonly version?: number;
  /** A change is refused when someone else made one meanwhile. */
  readonly etag?: string;
  readonly bindings?: readonly Binding[];
}

/** Names of accounts have at most 30 characters, and `publish-` is a part of them. */
const LONGEST = 22;
const TRIES = 8;
const services = ["iam", "iamcredentials", "sts"].map((name) => `${name}.googleapis.com`);

/** The workflows that may use each account. Only the first may touch the main line. */
const accounts = {
  publish: ["flows-main.yml", "flows-release.yml", "flows-stable.yml"],
  preview: ["flows-judge.yml"],
} as const;

/** The name of the folder, unless someone gives another. */
export const folderOf = (repo: string): string =>
  (repo.split("/")[1] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Does what is missing, or only says what that is. Returns how many steps were missing. */
export async function connect(
  { project, bucket }: Pick<Site, "project" | "bucket">,
  { repo, folder }: { readonly repo: string; readonly folder: string },
  { run, ask, say, pause }: ConnectionTools,
  change: boolean,
): Promise<number> {
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) {
    throw new Error(`"${repo}" is not a repository: write <owner>/<name>.`);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(folder) || folder.length > LONGEST) {
    throw new Error(
      `The folder "${folder}" needs small letters, digits and single dashes, at most ${LONGEST} ` +
        "characters. Choose one with --folder.",
    );
  }
  // These two have to work, or everything after them would look as if it were missing.
  const number = (
    await run("gcloud", "projects", "describe", project, "--format=value(projectNumber)")
  ).trim();
  const github = JSON.parse(await run("gh", "api", `repos/${repo}`)) as {
    id: number;
    full_name: string;
    default_branch: string;
  };

  const provider = `repo-${folder}`;
  const inPool = ["--location", "global", "--project", project];
  const pool = `projects/${number}/locations/global/workloadIdentityPools/github`;
  const branch = `@refs/heads/${github.default_branch}`;
  // By its id: someone else could take the name of a repository that was moved or deleted. And only the
  // main branch: a pull request could change a workflow and publish what it likes.
  const condition = `assertion.repository_id == '${github.id}' && assertion.workflow_ref.endsWith('${branch}')`;
  const emailOf = (kind: string): string => `${kind}-${folder}@${project}.iam.gserviceaccount.com`;
  const place = `gs://${bucket}/${folder}/`;

  const describes = (...args: string[]) =>
    run("gcloud", ...args).then(
      () => true,
      () => false,
    );
  async function patiently(make: () => Promise<unknown>): Promise<void> {
    for (let time = 1; ; time++) {
      try {
        await make();
        return;
      } catch (error) {
        const isNew = /does not exist|not found|NOT_FOUND/i.test((error as Error).message);
        if (!isNew || time === TRIES) throw error;
        await pause();
      }
    }
  }

  const account = (kind: keyof typeof accounts): Step => ({
    title: `The account ${emailOf(kind)}`,
    isDone: () =>
      describes("iam", "service-accounts", "describe", emailOf(kind), "--project", project),
    make: () =>
      run(
        ...(["gcloud", "iam", "service-accounts", "create", `${kind}-${folder}`] as const),
        ...["--project", project],
      ),
  });
  const mayUse = (kind: keyof typeof accounts, workflow: string): Step => {
    const member =
      `principalSet://iam.googleapis.com/${pool}/attribute.workflow/` +
      `${github.full_name}/.github/workflows/${workflow}${branch}`;
    const role = "roles/iam.workloadIdentityUser";
    const about = [emailOf(kind), "--project", project];
    return {
      title: `${workflow} may use ${kind}-${folder}`,
      isDone: async () =>
        (
          JSON.parse(
            await run(
              ...(["gcloud", "iam", "service-accounts", "get-iam-policy", ...about] as const),
              "--format=json",
            ),
          ) as Policy
        ).bindings?.some((one) => one.role === role && one.members.includes(member)) ?? false,
      make: () =>
        patiently(() =>
          run(
            ...(["gcloud", "iam", "service-accounts", "add-iam-policy-binding", ...about] as const),
            ...["--member", member, "--role", role, "--format=none"],
          ),
        ),
    };
  };
  // Not with gcloud: it can't read or change permissions of a folder once one of them has a condition.
  const permissions =
    `https://storage.googleapis.com/storage/v1/b/${bucket}/managedFolders/` +
    `${encodeURIComponent(`${folder}/`)}/iam`;
  const policyOf = () =>
    ask("GET", `${permissions}?optionsRequestedPolicyVersion=3`) as Promise<Policy>;
  const mayDo = (kind: keyof typeof accounts, role: string, what: string, only?: string): Step => {
    const member = `serviceAccount:${emailOf(kind)}`;
    return {
      title: `${kind}-${folder} ${what}`,
      isDone: async () =>
        ((await policyOf()).bindings ?? []).some(
          (one) =>
            one.role === role && one.members.includes(member) && one.condition?.expression === only,
        ),
      make: () =>
        patiently(async () => {
          const { etag, bindings = [] } = await policyOf();
          const condition = only && { title: "not-the-main-line", expression: only };
          const added: Binding = { role, members: [member], ...(condition && { condition }) };
          return ask("PUT", permissions, { version: 3, etag, bindings: [...bindings, added] });
        }),
    };
  };
  const inside = `projects/_/buckets/${bucket}/objects/${folder}`;
  const notTheMainLine = [
    `!resource.name.startsWith('${inside}/builds/')`,
    `!resource.name.startsWith('${inside}/refs/releases/')`,
    `resource.name != '${inside}/refs/main.json'`,
    `resource.name != '${inside}/index/main.json'`,
  ].join(" && ");
  const variable = (name: string, value: string): Step => ({
    title: `The variable ${name} of ${github.full_name}: ${value}`,
    isDone: async () => {
      const known = JSON.parse(
        await run("gh", "variable", "list", "--repo", github.full_name, "--json", "name,value"),
      ) as { name: string; value: string }[];
      return known.some((one) => one.name === name && one.value === value);
    },
    make: () => run("gh", "variable", "set", name, "--repo", github.full_name, "--body", value),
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
      title: "A place for the repositories that may come in",
      isDone: () => describes("iam", "workload-identity-pools", "describe", "github", ...inPool),
      make: () => run("gcloud", "iam", "workload-identity-pools", "create", "github", ...inPool),
    },
    {
      title: `${github.full_name} may come in, with the workflows of ${github.default_branch}`,
      isDone: async () => {
        const known = await run(
          ...(["gcloud", "iam", "workload-identity-pools", "providers", "describe"] as const),
          ...[provider, "--workload-identity-pool", "github", ...inPool],
          "--format=value(attributeCondition)",
        ).catch(() => undefined);
        if (known !== undefined && known.trim() !== condition) {
          throw new Stop(
            `The folder ${folder} belongs to another repository, or to another branch of this one. ` +
              "Choose another with --folder.",
          );
        }
        return known !== undefined;
      },
      make: () =>
        run(
          ...(["gcloud", "iam", "workload-identity-pools", "providers", "create-oidc"] as const),
          ...[provider, "--workload-identity-pool", "github", ...inPool],
          ...["--issuer-uri", "https://token.actions.githubusercontent.com"],
          "--attribute-mapping",
          "google.subject=assertion.sub,attribute.workflow=assertion.workflow_ref",
          ...["--attribute-condition", condition],
        ),
    },
    {
      title: `The folder ${place}, with permissions of its own`,
      isDone: () => describes("storage", "managed-folders", "describe", place),
      make: () => run("gcloud", "storage", "managed-folders", "create", place),
    },
    account("publish"),
    account("preview"),
    ...accounts.publish.map((workflow) => mayUse("publish", workflow)),
    ...accounts.preview.map((workflow) => mayUse("preview", workflow)),
    mayDo("publish", "roles/storage.objectUser", "reads and writes the folder"),
    mayDo("preview", "roles/storage.objectViewer", "reads the folder"),
    mayDo(
      ...(["preview", "roles/storage.objectUser"] as const),
      "writes in it, except for the main line",
      notTheMainLine,
    ),
    variable("FLOWS_STORE", `gs://${bucket}/${folder}`),
    variable("FLOWS_IDENTITY_PROVIDER", `${pool}/providers/${provider}`),
    variable("FLOWS_PUBLISH_ACCOUNT", emailOf("publish")),
    variable("FLOWS_PREVIEW_ACCOUNT", emailOf("preview")),
  ];
  return follow(steps, say, change);
}
