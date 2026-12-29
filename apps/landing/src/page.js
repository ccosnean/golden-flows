// The two things on the page that move: copying a line, and walking through the recorded journey.
// Without this file everything can still be read.
const heard = document.querySelector("[data-heard]");

for (const button of document.querySelectorAll("button[data-copy]")) {
  const code = button.parentElement?.querySelector("code");
  if (!code) continue;
  button.addEventListener("click", async () => {
    // What is only an explanation doesn't have to be pasted.
    const copy = /** @type {HTMLElement} */ (code.cloneNode(true));
    for (const note of copy.querySelectorAll(".faint")) note.remove();
    const text = (copy.textContent ?? "").replace(/\n{2,}/g, "\n").trim();
    const said = await navigator.clipboard.writeText(text).then(
      () => "Copied",
      () => "Select it",
    );
    button.textContent = said;
    if (heard) heard.textContent = said;
    setTimeout(() => {
      button.textContent = "Copy";
      if (heard) heard.textContent = "";
    }, 1600);
  });
}

const player = document.querySelector("[data-player]");
if (player) {
  const shots = [...player.querySelectorAll("[data-shot]")];
  const lines = [...document.querySelectorAll("[data-line]")];
  const controls = /** @type {HTMLElement} */ (player.querySelector(".controls"));
  const back = /** @type {HTMLButtonElement} */ (player.querySelector("[data-back]"));
  const next = /** @type {HTMLButtonElement} */ (player.querySelector("[data-next]"));
  const count = /** @type {HTMLElement} */ (player.querySelector("[data-count]"));
  let now = 0;

  /** @param {number} to */
  const show = (to) => {
    now = (to + shots.length) % shots.length;
    for (const [index, shot] of shots.entries()) {
      shot.classList.toggle("now", index === now);
      shot.toggleAttribute("inert", index !== now);
    }
    for (const [index, line] of lines.entries()) line.classList.toggle("now", index === now);
    count.textContent = `${now + 1} of ${shots.length}`;
    back.disabled = now === 0;
    next.textContent = now === shots.length - 1 ? "Start again" : "Next screen";
  };
  for (const shot of shots) {
    // The keyboard has the button below. Here a person taps where the test did, or anywhere else.
    shot.querySelector(".phone")?.addEventListener("click", () => show(now + 1));
  }
  back.addEventListener("click", () => show(now - 1));
  next.addEventListener("click", () => show(now + 1));
  // They lie on top of each other now, so a picture that comes later would flicker.
  for (const picture of player.querySelectorAll("img")) picture.loading = "eager";
  player.classList.add("ready");
  controls.hidden = false;
  show(0);
}
