import { type Listed, paths } from "@goldenflows/core";
import type { Person } from "./access.ts";

const TOOL = "ccosnean/goldenflows";
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

const brand =
  '<svg class="brand" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">' +
  '<rect x="2" y="3" width="8.5" height="14.5" rx="2.2"/><rect x="13.5" y="6.5" width="8.5" height="14.5" rx="2.2"/>' +
  '<circle cx="6.25" cy="13" r="2.2"/></svg>';

function html(title: string, body: string, script?: string): string {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="robots" content="noindex, nofollow"><meta name="color-scheme" content="light dark">' +
    `<title>${escaped(title)}</title><link rel="stylesheet" href="/_auth/site.css">` +
    `${script === undefined ? "" : `<script type="module" src="/_auth/${script}"></script>`}` +
    `</head><body>${body}</body></html>`
  );
}

/** The same on every page: where this is, and who is signed in. */
const bar = (site: string, { email }: Pick<Person, "email">, where = ""): string =>
  `<header class="bar"><a class="home" href="/">${brand}<span>${escaped(site)}</span></a>${where}` +
  `<span class="who">${escaped(email)}</span><a class="quiet" href="/_auth/logout">Sign out</a></header>`;

const isEmpty = ({ updated, pulls }: Pick<Listed, "updated" | "pulls">): boolean =>
  updated === undefined && pulls === 0;

function card(project: Listed, isOwner: boolean): string {
  const { id, title, flows, pulls, updated, cover } = project;
  const waits = isEmpty(project);
  const pictures = waits
    ? '<span class="waiting">Waiting for its first version</span>'
    : cover
        .map((image) => `<img src="/${id}/data/${paths.picture(image)}" alt="" loading="lazy">`)
        .join("");
  const facts = [
    updated === undefined ? "Nothing published yet" : plural(flows, "flow"),
    ...(pulls > 0 ? [plural(pulls, "open pull request")] : []),
    ...(updated === undefined ? [] : [`updated ${day.format(new Date(updated))}`]),
  ];
  // Without anything to look at, the next step is to publish.
  const address = waits && isOwner ? `/${id}/settings` : `/${id}/`;
  const settings = isOwner
    ? `<a class="quiet gear" href="/${id}/settings" aria-label="Settings of ${escaped(title)}">Settings</a>`
    : "";
  return (
    `<li class="card"><a class="open" href="${address}"><span class="cover">${pictures}</span>` +
    `<strong>${escaped(title)}</strong><span class="facts">${facts.join(" · ")}</span></a>${settings}</li>`
  );
}

/** The first page of a site with several projects: which one to look at. An owner can add one. */
export function homePage(
  site: string,
  projects: readonly Listed[],
  person: Pick<Person, "email" | "isOwner">,
): string {
  const { isOwner } = person;
  const add = isOwner
    ? '<button type="button" class="button main" id="new">New project</button>'
    : "";
  const list =
    projects.length === 0
      ? '<div class="nothing"><strong>Nothing has been published yet</strong>' +
        `<p>${isOwner ? "Make a project for your first app. Its screens show up here." : "The screens of your apps show up here."}</p></div>`
      : `<ul class="cards">${projects.map((one) => card(one, isOwner)).join("")}</ul>`;
  return html(
    site,
    `${bar(site, person)}<main class="wide"><div class="head"><div><h1>Projects</h1>` +
      `<p>Choose an app to see its screens, journey by journey.</p></div>${add}</div>${list}</main>`,
    isOwner ? "home.js" : undefined,
  );
}

const code = (text: string): string =>
  `<div class="code"><code>${escaped(text)}</code><button type="button" class="button small" data-copy="${escaped(text)}">Copy</button></div>`;

const panel = (id: string, title: string, about: string, body: string, action = ""): string =>
  `<section id="${id}" aria-labelledby="${id}-title" hidden><div class="head"><div>` +
  `<h2 id="${id}-title">${title}</h2><p>${about}</p></div>${action}</div>${body}</section>`;

/** Who may see a project, its keys, and how to publish to it. `settings.js` fills it in. */
export function settingsPage(
  site: string,
  project: Pick<Listed, "id" | "title" | "updated" | "pulls">,
  person: Pick<Person, "email">,
): string {
  const { id, title } = project;
  const waits = isEmpty(project);
  const name = escaped(title);
  const links = [
    ["publish", waits ? "Get started" : "Publishing"],
    ["access", "Access"],
    ["keys", "API keys"],
    ["delete", "Delete project"],
  ];
  const step = (what: string, about: string, body: string): string =>
    `<li id="step-${what}"><div><strong>${about}</strong>${body}</div></li>`;
  const publish =
    '<ol class="steps">' +
    step(
      "key",
      "Give the repository a key",
      '<p>Generate one, and keep it as the secret <code>GOLDENFLOWS_API_KEY</code>. On GitHub: Settings, then "Secrets and variables", then Actions.</p>' +
        '<button type="button" class="button" data-new-key>Generate key</button>',
    ) +
    step(
      "config",
      "Say where the project is",
      "<p>In <code>goldenflows.json</code> of the app:</p>" +
        `<div data-site-line>${code(`"site": "/${id}/"`)}</div>`,
    ) +
    step(
      "workflows",
      "Add the workflows",
      "<p>In the folder of the app. Commit what it writes.</p>" +
        code(`goldenflows init --tool ${TOOL}`),
    ) +
    step(
      "first",
      waits ? "Publish the first version" : "Publish",
      `<p>Merge the workflows on GitHub. That publishes the first version, and so does every merge after it. Was the key added later? Then start <code>goldenflows-update-site</code> once by hand.${waits ? "" : " This project has flows already."}</p>` +
        "<p>Without GitHub, from any computer:</p>" +
        code("GOLDENFLOWS_API_KEY=<key> goldenflows build --complete"),
    ) +
    "</ol>";
  return html(
    `Settings · ${title}`,
    bar(
      site,
      person,
      `<span class="slash">/</span><a class="here" href="${waits ? "settings" : `/${id}/`}">${name}</a>`,
    ) +
      `<main class="settings" data-project="${id}" data-title="${name}"${waits ? " data-waits" : ""}>` +
      `<nav aria-label="Settings">${links.map(([to, text]) => `<a href="#${to}">${text}</a>`).join("")}${waits ? "" : `<a class="back" href="/${id}/">Back to the flows</a>`}</nav><div class="panels">` +
      `<p class="problem" role="alert" id="problem"></p>` +
      panel(
        "publish",
        waits ? `Get ${name} on the site` : "Publishing",
        waits
          ? "Four steps, once for each repository."
          : "How the repository of this app sends its flows here.",
        publish,
      ) +
      panel(
        "access",
        "Who may see it",
        "People sign in with Google. A change counts within a minute.",
        '<ul class="rows" id="people" aria-label="Who may see it"></ul>',
        '<button type="button" class="button main" id="add-people">Add people</button>',
      ) +
      panel(
        "keys",
        "API keys",
        "A key lets a program publish to this project, and to no other.",
        '<ul class="rows" id="keys-now" aria-label="API keys"></ul><details id="ended" hidden><summary></summary><ul class="rows" aria-label="Retracted keys"></ul></details>',
        '<button type="button" class="button main" data-new-key>Generate key</button>',
      ) +
      panel(
        "delete",
        "Delete project",
        `Takes ${name} off the site for good.`,
        '<div class="danger"><div><strong>Everything goes</strong><p>All its versions, pull requests and pictures, its keys, and who may see it. The code of the app stays as it is. Nobody can undo this.</p></div>' +
          '<button type="button" class="button bad" id="delete-project">Delete project…</button></div>',
      ) +
      "</div></main>",
    "settings.js",
  );
}

/** For a project that isn't there and for one that someone may not see: it doesn't say which. */
export function missingPage(): string {
  return html(
    "Not found",
    '<main class="wide"><div class="nothing"><h1>There is nothing here</h1><p>Either there is no such project, or this ' +
      'account may not see it.</p><p><a href="/">All projects</a> · <a href="/_auth/logout">Sign out</a></p></div></main>',
  );
}
