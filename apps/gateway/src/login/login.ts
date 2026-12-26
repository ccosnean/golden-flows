import { FirebaseError, initializeApp } from "firebase/app";
import {
  browserPopupRedirectResolver,
  connectAuthEmulator,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithPopup,
} from "firebase/auth";
import type { LoginSettings } from "../settings.ts";

const settings = JSON.parse(
  document.getElementById("settings")?.textContent ?? "{}",
) as LoginSettings;
const button = document.getElementById("sign-in") as HTMLButtonElement;
const problem = document.getElementById("problem") as HTMLElement;

// Nothing is kept here: the session is a cookie that no script can read.
const auth = initializeAuth(initializeApp(settings.web), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});
if (settings.emulator) connectAuthEmulator(auth, settings.emulator, { disableWarnings: true });

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

/** Closing the window is an answer, not a problem. */
const closed = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request"]);

async function signIn(): Promise<string> {
  try {
    const result = await signInWithPopup(auth, provider);
    // Google's own token says whether a company manages the account. Firebase's doesn't.
    const googleToken = GoogleAuthProvider.credentialFromResult(result)?.idToken;
    const response = await fetch("/_auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: await result.user.getIdToken(), googleToken }),
    });
    if (response.ok) {
      // The same address answers with the flows now, down to the screen someone was sent.
      location.reload();
      return "";
    }
    const { error } = (await response.json()) as { error?: string };
    return error ?? `The server answered ${response.status}.`;
  } catch (error) {
    if (error instanceof FirebaseError && closed.has(error.code)) return "";
    if (error instanceof FirebaseError && error.code === "auth/popup-blocked") {
      return "The browser kept the window from opening. Allow it for this site and try again.";
    }
    return `It didn't work: ${(error as Error).message}`;
  }
}

button.addEventListener("click", async () => {
  button.disabled = true;
  problem.textContent = "";
  problem.textContent = await signIn();
  button.disabled = false;
});
