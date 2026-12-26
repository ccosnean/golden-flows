import { expect, it } from "vitest";
import { type ConnectionTools, connect, folderOf } from "../scripts/connection.ts";

const site = { project: "my-flows", bucket: "my-bucket" };
const shop = { repo: "robin/shop", folder: "shop" };

interface Binding {
  role: string;
  members: string[];
  condition?: { expression: string };
}

/** A stand-in for Google Cloud and GitHub: it has only what was made in it. */
function world() {
  const has = new Map<string, string>();
  const policies = new Map<string, Binding[]>();
  const variables = new Map<string, string>();
  const changes: string[] = [];
  let shy = 1;
  const after = (args: string[], name: string): string => args[args.indexOf(name) + 1] ?? "";
  const there = (what: string): string => {
    const found = has.get(what);
    if (found === undefined) throw new Error(`NOT_FOUND: ${what}`);
    return found;
  };

  const run: ConnectionTools["run"] = async (tool, ...args) => {
    const line = args.join(" ");
    if (tool === "gh") {
      if (args[0] === "api") {
        const [, owner, name] = (args[1] ?? "").split("/");
        const id = `${owner}/${name}` === "robin/shop" ? 7 : 8;
        return JSON.stringify({ id, full_name: `${owner}/${name}`, default_branch: "main" });
      }
      if (args[1] === "list") {
        return JSON.stringify([...variables].map(([name, value]) => ({ name, value })));
      }
      changes.push(line);
      variables.set(args[2] ?? "", after(args, "--body"));
      return "";
    }
    if (line.startsWith("projects describe")) return "42\n";
    if (line.startsWith("services list")) return has.get("services") ?? "";
    if (args.includes("get-iam-policy")) {
      const place = args[args.indexOf("get-iam-policy") + 1] ?? "";
      return JSON.stringify({ bindings: policies.get(place) ?? [] });
    }
    const verb = args.findIndex((one) => /^(describe|create|create-oidc)$/.test(one));
    // An account is made by its name, and asked for by its address.
    const what = `${args.slice(0, verb).join(" ")} ${args[verb + 1]?.split("@")[0]}`;
    if (args[verb] === "describe") return there(what);
    changes.push(line);
    if (line.startsWith("services enable")) {
      has.set("services", args.join("\n"));
    } else if (args.includes("add-iam-policy-binding")) {
      // An account that was just made isn't known everywhere.
      if (shy-- > 0) throw new Error("Service account publish-shop does not exist.");
      const place = args[args.indexOf("add-iam-policy-binding") + 1] ?? "";
      policies.set(place, [
        ...(policies.get(place) ?? []),
        { role: after(args, "--role"), members: [after(args, "--member")] },
      ]);
    } else {
      has.set(what, args.includes("create-oidc") ? after(args, "--attribute-condition") : "");
    }
    return "";
  };
  const said: string[] = [];
  const ask: ConnectionTools["ask"] = async (method, url, body) => {
    const { pathname, searchParams } = new URL(url);
    const [, bucket, folder = ""] =
      /\/b\/([^/]+)\/managedFolders\/([^/]+)\/iam$/.exec(pathname) ?? [];
    const place = `gs://${bucket}/${decodeURIComponent(folder)}`;
    there(`storage managed-folders ${place}`);
    const etag = `${policies.get(place)?.length ?? 0}`;
    if (method === "GET") {
      // Without it, conditions are left out of the answer.
      expect(searchParams.get("optionsRequestedPolicyVersion")).toBe("3");
      return { etag, bindings: policies.get(place) };
    }
    const wanted = body as { version: number; etag: string; bindings: Binding[] };
    expect(wanted).toMatchObject({ version: 3, etag });
    changes.push(`${method} ${url}`);
    policies.set(place, wanted.bindings);
    return {};
  };
  const tools: ConnectionTools = {
    run,
    ask,
    say: (text) => said.push(text),
    pause: async () => {},
  };
  return { tools, has, policies, variables, changes, said };
}

it("without a yes, it says what is missing and changes nothing", async () => {
  const { tools, changes, said } = world();
  expect(await connect(site, shop, tools, false)).toBe(said.length);
  expect(changes).toEqual([]);
});

it("gives a repository its own folder, and nothing the second time", async () => {
  const { tools, has, policies, variables, changes, said } = world();
  await connect(site, shop, tools, true);
  expect([...has.values()]).toContain(
    "assertion.repository_id == '7' && assertion.workflow_ref.endsWith('@refs/heads/main')",
  );
  expect(Object.fromEntries(variables)).toEqual({
    FLOWS_STORE: "gs://my-bucket/shop",
    FLOWS_IDENTITY_PROVIDER:
      "projects/42/locations/global/workloadIdentityPools/github/providers/repo-shop",
    FLOWS_PUBLISH_ACCOUNT: "publish-shop@my-flows.iam.gserviceaccount.com",
    FLOWS_PREVIEW_ACCOUNT: "preview-shop@my-flows.iam.gserviceaccount.com",
  });
  const before = changes.length;
  said.length = 0;
  await connect(site, shop, tools, true);
  expect(said.filter((line) => !line.startsWith("✓ "))).toEqual([]);
  expect(changes).toHaveLength(before);
  // Nothing is given on the whole bucket or the whole project.
  expect([...policies.keys()].sort()).toEqual([
    "gs://my-bucket/shop/",
    "preview-shop@my-flows.iam.gserviceaccount.com",
    "publish-shop@my-flows.iam.gserviceaccount.com",
  ]);
});

it("keeps two repositories apart, and what judges away from the main line", async () => {
  const { tools, policies } = world();
  await connect(site, shop, tools, true);
  await connect(site, { repo: "robin/web", folder: "web" }, tools, true);
  const membersOf = (place: string) =>
    (policies.get(place) ?? []).flatMap(({ members }) => members).join(" ");
  expect(membersOf("gs://my-bucket/shop/")).not.toContain("-web@");
  expect(membersOf("gs://my-bucket/web/")).not.toContain("-shop@");
  expect(membersOf("publish-shop@my-flows.iam.gserviceaccount.com")).not.toContain("robin/web");
  expect(membersOf("publish-shop@my-flows.iam.gserviceaccount.com")).not.toContain("flows-judge");
  const writes = (policies.get("gs://my-bucket/shop/") ?? []).find(
    ({ role, members }) =>
      role === "roles/storage.objectUser" && members[0]?.includes("preview-shop"),
  );
  for (const part of ["/builds/", "/refs/releases/", "/refs/main.json", "/index/main.json"]) {
    expect(writes?.condition?.expression).toContain(`objects/shop${part}'`);
  }
});

it("refuses a folder of another repository, and names that can't work", async () => {
  const { tools, changes } = world();
  await connect(site, shop, tools, true);
  const before = changes.length;
  const other = { repo: "kit/shop", folder: "shop" };
  await expect(connect(site, other, tools, true)).rejects.toThrow("belongs to another repository");
  await expect(connect(site, { ...shop, repo: "shop" }, tools, true)).rejects.toThrow("<owner>");
  const long = { ...shop, folder: "a-name-that-is-much-too-long" };
  await expect(connect(site, long, tools, true)).rejects.toThrow("at most 22");
  expect(changes).toHaveLength(before);
  expect(folderOf("robin/My_Shop.App")).toBe("my-shop-app");
});
