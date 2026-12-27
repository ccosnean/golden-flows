// What the settings page of a project asks for and changes. Only owners get this far.
import type { Allowed } from "./access.ts";
import { allowedOf, OWNERS, RULES } from "./access.ts";
import type { Files } from "./api.ts";
import { contentsOf, deleteProject } from "./delete_project.ts";
import type { Documents } from "./documents.ts";
import { keysOf, makeKey, retractKey } from "./keys.ts";
import { isProject } from "./projects.ts";
import { readRule } from "./rules.ts";
import { addressOf, type ProjectSettings } from "./wire.ts";

export const PROJECTS = "projects";

interface Site {
  readonly documents: Documents;
  readonly files: Files;
}

/** A request ends after 60 seconds. This leaves time for what is under way. */
const DELETING_MS = 35_000;
/** Tries of a change, when someone else changes the same rule. */
const TRIES = 5;
/** Blockers of ads and trackers stop addresses with these. */
const blocked =
  /^(ads?|adserver|analytics|banner|beacon|counter|metrics|pixel|stats|track(er|ing)?)$/;

const say = (status: number, error: string): Response => Response.json({ error }, { status });
const done = (): Response => new Response(null, { status: 204 });

async function bodyOf(request: Request): Promise<Readonly<Record<string, unknown>>> {
  const body: unknown = await request.json().catch(() => undefined);
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

const textOf = (value: unknown, most: number): string | undefined => {
  const text = typeof value === "string" ? value.trim().replaceAll(/\s+/g, " ") : "";
  return text === "" || text.length > most ? undefined : text;
};

/** Makes a place for a project, so it can have a key before anything is published. */
export async function createProject(
  { documents, files }: Site,
  request: Request,
): Promise<Response> {
  const body = await bodyOf(request);
  const title = textOf(body["title"], 60);
  if (title === undefined) return say(400, "Give it a name of at most 60 characters.");
  const id = textOf(body["address"], 60) ?? addressOf(title);
  if (!isProject(id)) {
    return say(400, "An address has only letters a to z, digits, and single dashes between them.");
  }
  if (blocked.test(id)) {
    return say(400, `Ad blockers stop addresses such as /${id}/. Choose a longer one.`);
  }
  const isTaken = (await files.list(`${id}/`)).length > 0;
  const fields = { title, created: new Date().toISOString() };
  if (isTaken || !(await documents.create(PROJECTS, id, fields))) {
    return say(409, `There is a project at /${id}/ already. Choose another address.`);
  }
  return Response.json({ id }, { status: 201 });
}

/** Answers `<project>/settings/<path>`. `changed` is called when someone may see more or less. */
export async function answerSettings(
  site: Site,
  request: Request,
  { project, path, by }: { readonly project: string; readonly path: string; readonly by: string },
  changed: () => void,
): Promise<Response> {
  const { documents, files } = site;
  const [, what, name] = /^(data|contents|people|keys|delete)(?:\/(.+))?$/.exec(path) ?? [];
  const asked = `${request.method} ${what}${name === undefined ? "" : "/"}`;
  switch (asked) {
    case "GET data":
      return Response.json(await settingsOf(documents, project));
    case "POST people": {
      const { rule: text, everywhere } = await bodyOf(request);
      const rule = readRule(typeof text === "string" ? text : "");
      if (rule === undefined) {
        return say(
          400,
          "Write an address such as robin@example.com, or *@example.com for all of a company.",
        );
      }
      await allow(documents, rule.text, everywhere === true ? undefined : project);
      changed();
      return done();
    }
    case "DELETE people/": {
      const rule = readRule(name ?? "");
      if (rule !== undefined) await disallow(documents, rule.text, project);
      changed();
      return done();
    }
    case "POST keys": {
      const body = await bodyOf(request);
      const called = textOf(body["name"], 60);
      if (called === undefined) return say(400, "Give the key a name of at most 60 characters.");
      const { text, key } = await makeKey(documents, { project, name: called, by });
      return Response.json({ text, key }, { status: 201 });
    }
    case "DELETE keys/":
      return (await retractKey(documents, project, name ?? ""))
        ? done()
        : say(404, "This project has no such key.");
    case "GET contents":
      return Response.json(await contentsOf(files, project));
    case "POST delete": {
      // Said again here: this can't be undone, whoever asks for it.
      if ((await bodyOf(request))["confirm"] !== project) {
        return say(400, `Write the address of the project to delete it: ${project}`);
      }
      const deleted = await deleteProject(
        site,
        project,
        () => forgetPeople(documents, project),
        DELETING_MS,
      );
      changed();
      return Response.json(deleted);
    }
    default:
      return say(404, "There is no such setting.");
  }
}

/** Takes a project from every rule that names it. One about every project stays. */
async function forgetPeople(documents: Documents, project: string): Promise<void> {
  for (const one of await documents.list(RULES)) {
    if (allowedOf(one)?.projects?.includes(project)) await disallow(documents, one.id, project);
  }
}

async function settingsOf(documents: Documents, project: string): Promise<ProjectSettings> {
  const [owners, rules, keys] = await Promise.all([
    documents.list(OWNERS),
    documents.list(RULES),
    keysOf(documents, project),
  ]);
  const about = rules
    .flatMap((one) => allowedOf(one) ?? [])
    .filter(({ projects }: Allowed) => projects === undefined || projects.includes(project));
  return {
    owners: owners.map(({ id }) => id).sort(),
    people: about
      .map(({ text, projects }) => ({ rule: text, everywhere: projects === undefined }))
      .sort((a, b) => a.rule.localeCompare(b.rule, "en")),
    keys,
  };
}

/** Lets a rule see one project more, or every one. */
async function allow(documents: Documents, rule: string, project: string | undefined) {
  await inTurns(rule, async () => {
    const known = await documents.get(RULES, rule);
    if (known === undefined) {
      return documents.create(RULES, rule, project === undefined ? {} : { projects: [project] });
    }
    const { projects } = allowedOf(known) ?? {};
    if (projects === undefined || (project !== undefined && projects.includes(project)))
      return true;
    if (project !== undefined) {
      return documents.patch(RULES, rule, { projects: [...projects, project] }, known.version);
    }
    // Being about every project is having no list, so it is made again.
    return (
      (await documents.remove(RULES, rule, known.version)) && documents.create(RULES, rule, {})
    );
  });
}

/** Takes one project from a rule. One that is about every project goes as a whole. */
async function disallow(documents: Documents, rule: string, project: string) {
  await inTurns(rule, async () => {
    const known = await documents.get(RULES, rule);
    if (known === undefined) return true;
    const left = allowedOf(known)?.projects?.filter((one) => one !== project) ?? [];
    return left.length === 0
      ? documents.remove(RULES, rule, known.version)
      : documents.patch(RULES, rule, { projects: left }, known.version);
  });
}

async function inTurns(rule: string, change: () => Promise<boolean>): Promise<void> {
  for (let time = 0; time < TRIES; time++) if (await change()) return;
  throw new Error(`The rule ${rule} keeps changing.`);
}
