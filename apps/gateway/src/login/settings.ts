import type { Deleted, Key, ProjectContents, ProjectSettings } from "../wire.ts";
import { ask, button, copy, field, h, openDialog } from "./ask.ts";

const DAY = 24 * 60 * 60_000;

const main = document.querySelector("main") as HTMLElement;
const { project = "", title = "", waits } = main.dataset;
const settings = `/${project}/settings`;
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateOf = (time: string): string => day.format(new Date(time));
const plural = (count: number, word: string): string =>
  `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;

let now: ProjectSettings = { owners: [], people: [], keys: [] };

// One part at a time. Which one is in the address, so it can be sent to someone.
const panels = [...document.querySelectorAll<HTMLElement>(".panels > section")];
function showPanel(): void {
  const wanted = location.hash.slice(1);
  const usual = waits === undefined ? "access" : "publish";
  const id = panels.some((panel) => panel.id === wanted) ? wanted : usual;
  for (const panel of panels) panel.hidden = panel.id !== id;
  for (const link of document.querySelectorAll<HTMLAnchorElement>("nav a")) {
    if (link.hash === `#${id}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("hashchange", showPanel);
showPanel();

const initial = (text: string, look = ""): HTMLElement =>
  h("span", { class: `face ${look}`.trim(), "aria-hidden": "true" }, text);

function row(face: HTMLElement, name: string, about: string, ...rest: HTMLElement[]): HTMLElement {
  const text = h("span", { class: "text" }, h("strong", {}, name), h("span", {}, about));
  return h("li", {}, face, text, ...rest);
}

function personRow(rule: string, everywhere: boolean): HTMLElement {
  const isWide = rule.includes("*");
  const remove = button("Remove", "small");
  remove.setAttribute("aria-label", `Remove ${rule}`);
  remove.addEventListener("click", () => {
    openDialog({
      title: `Remove ${rule}?`,
      body: [
        h(
          "p",
          {},
          everywhere
            ? `This rule is about every project of the site, so ${isWide ? "these people" : "they"} lose all of them, not only ${title}.`
            : `${isWide ? "These people" : "They"} can't see ${title} anymore, unless another rule lets them in.`,
        ),
      ],
      send: button(everywhere ? "Remove from every project" : "Remove", "bad", "submit"),
      act: async (dialog) => {
        await ask("DELETE", `${settings}/people/${encodeURIComponent(rule)}`);
        await load();
        dialog.close();
      },
    });
  });
  return row(
    initial(isWide ? "*" : rule.charAt(0).toUpperCase(), isWide ? "wide" : ""),
    rule,
    isWide ? `Everyone it fits, if their company manages the account` : "One person",
    h("span", { class: "chip" }, everywhere ? "Every project" : "This project"),
    remove,
  );
}

function keyRow(key: Key): HTMLElement {
  const { id, name, created, by, used, retracted } = key;
  const about = [
    `gfk_${id}…`,
    `made ${dateOf(created)} by ${by}`,
    ...(retracted === undefined ? [] : [`retracted ${dateOf(retracted)}`]),
  ].join(" · ");
  if (retracted !== undefined) return row(initial("–"), name, about);
  const retract = button("Retract", "small");
  retract.setAttribute("aria-label", `Retract ${name}`);
  retract.addEventListener("click", () => {
    openDialog({
      title: `Retract "${name}"?`,
      body: [
        h(
          "p",
          {},
          "Whatever publishes with it is refused from now on. It can't be turned on again, but you can generate another.",
        ),
        used === undefined
          ? undefined
          : h("p", { class: "note" }, `It was last used on ${dateOf(used)}.`),
      ],
      send: button("Retract key", "bad", "submit"),
      act: async (dialog) => {
        await ask("DELETE", `${settings}/keys/${id}`);
        await load();
        dialog.close();
      },
    });
  });
  const face = initial("", "key");
  face.innerHTML =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/></svg>';
  const chip = used === undefined ? "Never used" : `Used ${dateOf(used)}`;
  return row(face, name, about, h("span", { class: "chip" }, chip), retract);
}

const nothing = (text: string): HTMLElement => h("li", { class: "none" }, text);

async function load(): Promise<void> {
  now = await ask<ProjectSettings>("GET", `${settings}/data`);
  byId("people").replaceChildren(
    ...now.owners.map((owner) =>
      row(
        initial(owner.charAt(0).toUpperCase()),
        owner,
        "Sees every project and changes settings",
        h("span", { class: "chip owner" }, "Owner"),
      ),
    ),
    ...now.people.map(({ rule, everywhere }) => personRow(rule, everywhere)),
  );
  const good = now.keys.filter(({ retracted }) => retracted === undefined);
  const ended = now.keys.filter(({ retracted }) => retracted !== undefined);
  byId("keys-now").replaceChildren(
    ...(good.length > 0
      ? good.map(keyRow)
      : [nothing("No key yet. Without one, nothing can publish here.")]),
  );
  const details = byId("ended");
  details.hidden = ended.length === 0;
  (details.querySelector("summary") as HTMLElement).textContent = `Retracted (${ended.length})`;
  details.querySelector("ul")?.replaceChildren(...ended.map(keyRow));
  byId("step-key").toggleAttribute("data-done", good.length > 0);
  byId("step-first").toggleAttribute("data-done", waits === undefined);
}

byId("add-people").addEventListener("click", () => {
  const says = h("span");
  const { row: address, input } = field(
    "Address",
    { type: "text", inputmode: "email", autocapitalize: "off", placeholder: "robin@example.com" },
    says,
  );
  const explain = (): void => {
    const rule = input.value.trim();
    says.textContent = !rule.includes("*")
      ? "One person. For everyone at a company, write *@example.com."
      : `Everyone with such an address, if their company manages the account with Google Workspace.`;
  };
  input.addEventListener("input", explain);
  explain();
  const choice = (value: string, name: string, about: string, checked: boolean): HTMLElement =>
    h(
      "label",
      { class: "choice" },
      h("input", { type: "radio", name: "where", value, checked }),
      h("span", {}, h("strong", {}, name), h("span", {}, about)),
    );
  const everywhere = choice("all", "Every project", "Also the ones that come later", false);
  openDialog({
    title: "Add people",
    body: [
      address,
      h(
        "fieldset",
        {},
        h("legend", {}, "What they may see"),
        choice("one", `Only ${title}`, "No other project of this site", true),
        everywhere,
      ),
    ],
    send: button("Add", "main", "submit"),
    act: async (dialog) => {
      const all = everywhere.querySelector("input")?.checked === true;
      await ask("POST", `${settings}/people`, { rule: input.value, everywhere: all });
      await load();
      dialog.close();
    },
  });
});

/** Shows a new key until it is copied. The site itself doesn't know it anymore. */
function showOnce(text: string, { id, name }: Key): void {
  const secret = h("code", {}, text);
  const take = button("Copy", "main", "submit");
  let isCopied = false;
  const about = h("p", {}, "Copy it now: this is the only time it is shown.");
  const { element, close } = openDialog({
    title: `The key "${name}"`,
    body: [
      about,
      h("div", { class: "code secret" }, secret),
      h(
        "p",
        { class: "note" },
        "Keep it as the secret ",
        h("code", {}, "GOLDEN_FLOWS_API_KEY"),
        " of the repository, never in a file of it.",
      ),
    ],
    send: take,
    act: async (dialog) => {
      if (isCopied) return dialog.close();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        dialog.say("The browser didn't let it be copied. Select the key and copy it yourself.");
        return;
      }
      isCopied = true;
      secret.textContent = `gfk_${id}_${"•".repeat(24)}`;
      about.textContent = "Copied. It can't be shown again.";
      take.textContent = "Done";
      leave.remove();
    },
  });
  const leave = element.querySelector(".actions button") as HTMLButtonElement;
  leave.textContent = "Close without copying";
  // Escape is pressed by habit, and the key would be lost.
  element.addEventListener("cancel", (event) => {
    if (isCopied) return close();
    event.preventDefault();
  });
  take.focus();
}

for (const start of document.querySelectorAll("[data-new-key]")) {
  start.addEventListener("click", () => {
    const { row: name, input } = field(
      "Name",
      { maxlength: "60", placeholder: "GitHub" },
      "Where it is used, so you know which one to retract.",
    );
    openDialog({
      title: "Generate key",
      body: [name],
      send: button("Generate", "main", "submit"),
      act: async (dialog) => {
        const { text, key } = await ask<{ text: string; key: Key }>("POST", `${settings}/keys`, {
          name: input.value,
        });
        dialog.close();
        showOnce(text, key);
        await load();
      },
    });
  });
}

byId("delete-project").addEventListener("click", async () => {
  const keys = now.keys.filter(({ retracted }) => retracted === undefined);
  const recent = keys.filter(({ used }) => Date.now() - Date.parse(used ?? "") < 2 * DAY);
  const own = now.people.filter(({ everywhere }) => !everywhere);
  const lost = h("ul", { class: "lost" }, h("li", {}, "Counting what is in it…"));
  const sure = h("input", { type: "checkbox" });
  const { row: address, input } = field("", {
    autocapitalize: "off",
    "aria-label": "Address of the project",
  });
  address.querySelector("span")?.replaceChildren("Write ", h("code", {}, project), " to go on");
  const send = button("Delete for good", "bad", "submit");
  let isCounted = false;
  const check = (): void => {
    send.disabled = !(isCounted && sure.checked && input.value.trim() === project);
  };
  sure.addEventListener("change", check);
  input.addEventListener("input", check);
  const dialog = openDialog({
    title: `Delete ${title}?`,
    body: [
      lost,
      recent.length === 0
        ? undefined
        : h(
            "p",
            { class: "warning" },
            `Something still publishes here: ${recent.map(({ name }) => `"${name}"`).join(", ")} was used in the last two days. Its next run will fail.`,
          ),
      h("label", { class: "check" }, sure, "I know that nobody can bring it back"),
      address,
    ],
    send,
    act: async ({ say }) => {
      for (;;) {
        const { left } = await ask<Deleted>("POST", `${settings}/delete`, {
          confirm: input.value.trim(),
        });
        if (left === 0) break;
        say(`Deleting. ${plural(left, "file")} left, keep this page open.`);
      }
      location.replace("/");
    },
  });
  check();
  try {
    const { files, versions, pulls } = await ask<ProjectContents>("GET", `${settings}/contents`);
    lost.replaceChildren(
      h(
        "li",
        {},
        `${plural(versions, "version")} of its main line and ${plural(pulls, "pull request")}`,
      ),
      h("li", {}, `${plural(files, "file")} in all, with every picture`),
      h("li", {}, `${plural(keys.length, "key")} that can publish now`),
      h("li", {}, `${plural(own.length, "rule")} about who may see only this project`),
    );
    isCounted = true;
    check();
  } catch (error) {
    lost.remove();
    dialog.say((error as Error).message);
  }
});

// The address of this site, which only the browser knows for sure.
const line = `"site": "${location.origin}/${project}/"`;
const place = document.querySelector("[data-site-line]") as HTMLElement;
(place.querySelector("code") as HTMLElement).textContent = line;
(place.querySelector("[data-copy]") as HTMLElement).dataset["copy"] = line;
for (const from of document.querySelectorAll<HTMLElement>("[data-copy]")) {
  from.addEventListener("click", () => void copy(from.dataset["copy"] ?? "", from));
}

load().catch((error: Error) => {
  byId("problem").textContent = error.message;
});
