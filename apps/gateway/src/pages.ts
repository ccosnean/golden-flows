import { type Listed, paths } from "@golden-flows/core";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

function card({ id, title, flows, pulls, updated, cover }: Listed, isOwner: boolean): string {
  const pictures = cover
    .map((image) => `<img src="/${id}/data/${paths.picture(image)}" alt="" loading="lazy">`)
    .join("");
  const isEmpty = updated === undefined && pulls === 0;
  const facts = [
    updated === undefined ? "Nothing on its main line yet" : plural(flows, "flow"),
    ...(pulls > 0 ? [plural(pulls, "open pull request")] : []),
    ...(updated === undefined ? [] : [`updated ${day.format(new Date(updated))}`]),
  ];
  // Without anything to look at, the next step is a key.
  const address = isEmpty && isOwner ? `/${id}/settings` : `/${id}/`;
  return (
    `<li><a href="${address}"><span class="cover">${pictures}</span>` +
    `<strong>${escaped(title)}</strong><span class="facts">${facts.join(" · ")}</span></a></li>`
  );
}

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

/** The first page of a site with several projects: which one to look at. An owner can add one. */
export function homePage(site: string, projects: readonly Listed[], isOwner: boolean): string {
  const list =
    projects.length === 0
      ? '<p class="none">Nothing has been published yet.</p>'
      : "<p>Choose an app to see its screens, journey by journey.</p>" +
        `<ul class="cards">${projects.map((one) => card(one, isOwner)).join("")}</ul>`;
  const add = isOwner
    ? '<section><h2>Add a project</h2><p>It gets a page of its own, and keys to publish with.</p><form id="add">' +
      '<label>Name<input name="title" required maxlength="60" autocomplete="off"></label>' +
      '<button>Add project</button></form><p class="problem" role="alert"></p></section>'
    : "";
  return html(
    site,
    `<header><h1>${escaped(site)}</h1><a href="/_auth/logout">Sign out</a></header>` +
      `<main>${list}${add}</main>`,
    isOwner ? "home.js" : undefined,
  );
}

/** Who may see a project, and its keys. `settings.js` fills it in. */
export function settingsPage({ id, title }: Pick<Listed, "id" | "title">): string {
  return html(
    `Settings · ${title}`,
    `<header><h1>${escaped(title)}</h1><nav><a href="/${id}/">Flows</a><a href="/">All projects</a></nav></header>` +
      `<main class="settings" data-project="${id}"><section><h2>Who may see it</h2>` +
      "<p>One address, or <code>*@example.com</code> for everyone with an account of a company. " +
      "A change counts within a minute.</p>" +
      '<ul id="people" class="rows" aria-label="Who may see it"></ul><form id="allow">' +
      '<label>Address<input name="rule" required placeholder="robin@example.com" autocomplete="off" autocapitalize="off" spellcheck="false"></label>' +
      '<label class="check"><input type="checkbox" name="everywhere"> In every project of this site</label>' +
      '<button>Allow</button></form><p class="problem" role="alert"></p></section>' +
      "<section><h2>Keys</h2><p>A key lets a program publish to this project, and to no other.</p>" +
      '<div id="made" role="status"></div><ul id="keys" class="rows" aria-label="Keys"></ul><form id="make">' +
      '<label>Name<input name="name" required maxlength="60" placeholder="GitHub, main line" autocomplete="off"></label>' +
      '<fieldset><legend>What it may do</legend><label class="check"><input type="radio" name="kind" value="publish" checked> Publish: the main line, releases and pull requests</label>' +
      '<label class="check"><input type="radio" name="kind" value="preview"> Preview: only pull requests</label></fieldset>' +
      '<button>Generate key</button></form><p class="problem" role="alert"></p></section></main>',
    "settings.js",
  );
}

/** For a project that isn't there and for one that someone may not see: it doesn't say which. */
export function missingPage(): string {
  return html(
    "Not found",
    "<header><h1>There is nothing here</h1></header><main><p>Either there is no such project, or this " +
      'account may not see it.</p><p><a href="/">All projects</a> · <a href="/_auth/logout">Sign out</a></p></main>',
  );
}
