import { type Listed, paths } from "@golden-flows/core";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

function card({ id, title, flows, pulls, updated, cover }: Listed): string {
  const pictures = cover
    .map((image) => `<img src="/${id}/data/${paths.picture(image)}" alt="" loading="lazy">`)
    .join("");
  const facts = [
    updated === undefined ? "Nothing on its main line yet" : plural(flows, "flow"),
    ...(pulls > 0 ? [plural(pulls, "open pull request")] : []),
    ...(updated === undefined ? [] : [`updated ${day.format(new Date(updated))}`]),
  ];
  return (
    `<li><a href="/${id}/"><span class="cover">${pictures}</span>` +
    `<strong>${escaped(title)}</strong><span class="facts">${facts.join(" · ")}</span></a></li>`
  );
}

/** The first page of a site with several projects: which one to look at. */
export function homePage(site: string, projects: readonly Listed[]): string {
  const list =
    projects.length === 0
      ? '<p class="none">Nothing has been published yet.</p>'
      : `<p>Choose an app to see its screens, journey by journey.</p><ul>${projects.map(card).join("")}</ul>`;
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="robots" content="noindex, nofollow"><meta name="color-scheme" content="light dark">' +
    `<title>${escaped(site)}</title><link rel="stylesheet" href="/_auth/home.css"></head><body>` +
    `<header><h1>${escaped(site)}</h1><a href="/_auth/logout">Sign out</a></header>` +
    `<main>${list}</main></body></html>`
  );
}
