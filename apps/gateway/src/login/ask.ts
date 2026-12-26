/** Asks the site for something, or to change it. A problem is an error with words for a person. */
export async function ask<T = unknown>(method: string, address: string, body?: object): Promise<T> {
  const response = await fetch(address, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  }).catch(() => {
    throw new Error("The site can't be reached. Try again.");
  });
  if (response.status === 204) return undefined as T;
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.status === 401) throw new Error("The session is over. Load the page again.");
  if (!response.ok) throw new Error(answer.error ?? `The site answered ${response.status}.`);
  return answer;
}

type Child = Node | string | undefined;

/** An element with attributes and what is in it. Text stays text. */
export function h<K extends keyof HTMLElementTagNameMap>(
  name: K,
  attributes: Readonly<Record<string, string | boolean>> = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== false) element.setAttribute(key, value === true ? "" : value);
  }
  element.append(...children.filter((child) => child !== undefined));
  return element;
}

export const button = (text: string, look = "", type: "button" | "submit" = "button") =>
  h("button", { type, class: `button ${look}`.trim() }, text);

/** Copies, and says so on the button for a moment. False when the browser doesn't let it. */
export async function copy(text: string, from: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  const before = from.textContent;
  from.textContent = "Copied";
  setTimeout(() => {
    from.textContent = before;
  }, 1500);
  return true;
}

export interface Dialog {
  readonly element: HTMLDialogElement;
  readonly say: (problem: string) => void;
  readonly close: () => void;
}

/** Something to fill in or agree to, on top of the page. `act` runs when it is sent, once at a time. */
export function openDialog({
  title,
  body,
  send,
  act,
}: {
  readonly title: string;
  readonly body: readonly Child[];
  readonly send: HTMLButtonElement;
  readonly act: (dialog: Dialog) => Promise<void>;
}): Dialog {
  const problem = h("p", { class: "problem", role: "alert" });
  const cancel = button("Cancel");
  const form = h(
    "form",
    { novalidate: true },
    h("h2", { id: "dialog-title" }, title),
    ...body,
    problem,
    h("div", { class: "actions" }, cancel, send),
  );
  const element = h("dialog", { "aria-labelledby": "dialog-title" }, form);
  const dialog: Dialog = {
    element,
    say: (text) => {
      problem.textContent = text;
    },
    close: () => element.close(),
  };
  let busy = false;
  cancel.addEventListener("click", dialog.close);
  element.addEventListener("close", () => element.remove());
  // What is under way goes on, so it doesn't look as if it had been stopped.
  element.addEventListener("cancel", (event) => busy && event.preventDefault());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || send.disabled) return;
    busy = true;
    send.disabled = true;
    cancel.disabled = true;
    dialog.say("");
    try {
      await act(dialog);
    } catch (error) {
      dialog.say((error as Error).message);
    }
    busy = false;
    send.disabled = false;
    cancel.disabled = false;
  });
  document.body.append(element);
  element.showModal();
  form.querySelector<HTMLElement>("input")?.focus();
  return dialog;
}

/** A field with its label, and what helps to fill it in. */
export function field(
  label: string,
  attributes: Readonly<Record<string, string | boolean>>,
  hint?: Child,
): { readonly row: HTMLElement; readonly input: HTMLInputElement } {
  const input = h("input", { autocomplete: "off", spellcheck: "false", ...attributes });
  const about = hint === undefined ? undefined : h("span", { class: "hint" }, hint);
  return { row: h("label", { class: "field" }, h("span", {}, label), input, about), input };
}
