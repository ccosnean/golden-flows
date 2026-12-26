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

/** Does something when a form is sent, once at a time, and shows under it what went wrong. */
export function onSend(
  id: string,
  act: (values: FormData, form: HTMLFormElement) => Promise<void>,
) {
  const form = document.getElementById(id) as HTMLFormElement;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const button = form.querySelector("button") as HTMLButtonElement;
    void during(button, form.nextElementSibling as HTMLElement, () =>
      act(new FormData(form), form),
    );
  });
}

export async function during(
  button: HTMLButtonElement,
  problem: HTMLElement,
  act: () => Promise<void>,
): Promise<void> {
  button.disabled = true;
  problem.textContent = "";
  try {
    await act();
  } catch (error) {
    problem.textContent = (error as Error).message;
  }
  button.disabled = false;
}
