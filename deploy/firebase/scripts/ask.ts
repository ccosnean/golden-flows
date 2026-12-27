import { start } from "./start.ts";

export type Ask = (
  method: "GET" | "PATCH" | "POST" | "PUT",
  url: string,
  body?: object,
) => Promise<unknown>;

/** Asks Google's own addresses, as whoever is signed in to gcloud. */
export const asker =
  (project: string): Ask =>
  async (method, url, body) => {
    const token = await start("gcloud", ["auth", "print-access-token", "--quiet"], ".");
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        "Content-Type": "application/json",
        "X-Goog-User-Project": project,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok)
      throw new Error(`${response.status} ${(await response.text()).slice(0, 500)}`);
    return response.json();
  };
