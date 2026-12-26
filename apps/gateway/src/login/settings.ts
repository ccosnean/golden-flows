import type { Key, ProjectSettings } from "../wire.ts";
import { ask, during, onSend } from "./ask.ts";

const { project } = (document.querySelector("main") as HTMLElement).dataset;
const settings = `/${project}/settings`;
const people = document.getElementById("people") as HTMLElement;
const keys = document.getElementById("keys") as HTMLElement;
const made = document.getElementById("made") as HTMLElement;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateOf = (time: string): string => day.format(new Date(time));

function element(name: string, text = "", className = ""): HTMLElement {
  const made = document.createElement(name);
  made.textContent = text;
  if (className !== "") made.className = className;
  return made;
}

/** A button that asks once more before it does something that can't be undone. */
function twice(text: string, sure: string, about: string, act: () => Promise<void>): HTMLElement {
  const button = element("button", text, "quiet") as HTMLButtonElement;
  button.type = "button";
  button.setAttribute("aria-label", `${text} ${about}`);
  let asked = false;
  const reset = (): void => {
    asked = false;
    button.textContent = text;
    button.setAttribute("aria-label", `${text} ${about}`);
  };
  button.addEventListener("blur", reset);
  button.addEventListener("click", () => {
    if (!asked) {
      asked = true;
      button.textContent = sure;
      button.setAttribute("aria-label", `${sure} ${about}`);
      return;
    }
    const problem = button.closest("section")?.querySelector(".problem") as HTMLElement;
    void during(button, problem, act).then(reset);
  });
  return button;
}

function row(title: string, about: string, ...buttons: HTMLElement[]): HTMLElement {
  const item = element("li");
  const text = element("span");
  text.append(element("strong", title), element("span", about, "about"));
  item.append(text, ...buttons);
  return item;
}

function keyRow({ id, name, kind, created, by, used, retracted }: Key): HTMLElement {
  const about = [
    kind === "publish" ? "Publish" : "Preview",
    `gfk_${id}_…`,
    `made ${dateOf(created)} by ${by}`,
    used === undefined ? "never used" : `last used ${dateOf(used)}`,
  ];
  if (retracted !== undefined) {
    const item = row(name, [...about, `retracted ${dateOf(retracted)}`].join(" · "));
    item.className = "ended";
    return item;
  }
  const retract = twice("Retract", "Retract for good", name, async () => {
    await ask("DELETE", `${settings}/keys/${id}`);
    await show();
  });
  return row(name, about.join(" · "), retract);
}

async function show(): Promise<void> {
  const now = await ask<ProjectSettings>("GET", `${settings}/data`);
  people.replaceChildren(
    ...now.owners.map((owner) => row(owner, "Owner: sees every project and changes settings")),
    ...now.people.map(({ rule, everywhere }) =>
      row(
        rule,
        everywhere ? "In every project" : "In this project",
        twice(
          "Remove",
          everywhere ? "Remove from every project" : "Remove for sure",
          rule,
          async () => {
            await ask("DELETE", `${settings}/people/${encodeURIComponent(rule)}`);
            await show();
          },
        ),
      ),
    ),
  );
  keys.replaceChildren(...now.keys.map(keyRow));
}

/** Shows a new key until it is copied. The site itself doesn't know it anymore. */
function showOnce(text: string, name: string): void {
  const code = element("code", text);
  const copy = element("button", "Copy and hide") as HTMLButtonElement;
  copy.type = "button";
  const problem = element("p", "", "problem");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      problem.textContent =
        "The browser didn't let it be copied. Select the key and copy it yourself.";
      return;
    }
    made.replaceChildren(element("p", `The key "${name}" is copied. It can't be shown again.`));
  });
  made.replaceChildren(
    element("strong", `The key "${name}"`),
    element("p", "This is the only time it is shown. Put it where secrets are kept."),
    code,
    copy,
    problem,
  );
  copy.focus();
}

onSend("allow", async (values, form) => {
  await ask("POST", `${settings}/people`, {
    rule: values.get("rule"),
    everywhere: values.has("everywhere"),
  });
  form.reset();
  await show();
});

onSend("make", async (values, form) => {
  const { text, key } = await ask<{ text: string; key: Key }>("POST", `${settings}/keys`, {
    name: values.get("name"),
    kind: values.get("kind"),
  });
  showOnce(text, key.name);
  form.reset();
  await show();
});

show().catch((error: Error) => {
  (document.querySelector(".problem") as HTMLElement).textContent = error.message;
});
