// Makes the public page in out/: the page, the live demo with its recordings, and the texts for agents.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isReadable, paths } from "@goldenflows/core";
import manifest from "../package.json" with { type: "json" };
import {
  differenceOf,
  pictureOf,
  reportOf,
  type Step,
  stepOf,
  stepsOf,
  store,
} from "./recorded.ts";
import { address, github, repo } from "./site.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const top = join(root, "../..");
const out = join(root, "out");
rmSync(out, { recursive: true, force: true });
for (const folder of ["pictures", "fonts"]) mkdirSync(join(out, folder), { recursive: true });

const escaped = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/** A recorded screen. The same picture is copied only once. */
function screen(step: Step, alt: string, more = ""): string {
  const { width, height } = step.picture;
  cpSync(pictureOf(step), join(out, "pictures", step.image));
  return `<img src="/pictures/${step.image}" width="${width}" height="${height}" alt="${escaped(alt)}"${more}>`;
}
/** Positions can't be in the page itself: its policy only takes styles from the file. */
const rules: string[] = [];
const percent = (part: number): string => `${(part * 100).toFixed(2)}%`;

// The top: one pull request, before and after.
const PULL = 6;
const line = `pull-${PULL}`;
const before = stepOf("account/sign_in", "products");
const after = stepOf("account/sign_in", "products", "default", line);
const box = differenceOf(before, after);
const { width, height } = after.picture;
rules.push(
  `.differs{left:${percent(box.x / width)};top:${percent(box.y / height)};` +
    `width:${percent(box.width / width)};height:${percent(box.height / height)}}`,
);

// What the pull request said, and what changed.
const report = reportOf(PULL);
const [said] = report.scope.patterns;
if (said === undefined) throw new Error(`Pull request ${PULL} says nothing about its scope.`);
const unexpected = report.flows.filter(({ judgement }) => judgement === "unexpected");
// What is checked less than before comes before what went as it was said.
const rest = report.flows
  .filter(({ judgement }) => judgement !== "unexpected")
  .sort((a, b) => Number(b.status === "removed") - Number(a.status === "removed"));
const row = ({ id, title, status, judgement }: (typeof report.flows)[number]): string => {
  const surprise = judgement === "unexpected";
  const [kind, words] = surprise
    ? ["surprise", "Not expected"]
    : status === "removed"
      ? ["gone", "Not recorded anymore"]
      : ["meant", "Expected"];
  return `<li><span class="name">${escaped(title)} <code>${id}</code></span><span class="mark ${kind}">${words}</span></li>`;
};

// One test, and the screens it makes.
const steps = stepsOf("checkout/pay");
const player = steps.map((step, index) => {
  const spot = step.action?.hotspot;
  if (spot !== undefined) {
    rules.push(
      `.spot-${index}{left:${percent(spot.x)};top:${percent(spot.y)};` +
        `width:${percent(spot.width)};height:${percent(spot.height)}}`,
    );
  }
  const words = step.name.replaceAll("_", " ");
  return (
    `<li class="shot" data-shot="${index}"><div class="phone">${screen(step, `The screen “${words}”`, ' loading="lazy"')}` +
    (spot === undefined ? "" : `<span class="spot spot-${index}"></span>`) +
    `</div><p><b>${words}</b>${step.action ? `<span>${escaped(step.action.text)}</span>` : "<span>The end of the journey</span>"}</p></li>`
  );
});

const variants = [
  ["default", "Phone"],
  ["dark", "Phone, dark"],
  ["small-phone", "Small phone"],
  ["tablet", "Tablet"],
].map(
  ([variant = "", words = ""]) =>
    `<li class="${variant}"><div class="phone">${screen(stepOf("checkout/pay", "product", variant), `A product on: ${words}`, ' loading="lazy"')}</div><p>${words}</p></li>`,
);

const values: Record<string, string> = {
  ADDRESS: address,
  REPO: repo,
  VERSION: manifest.version,
  PULL: String(PULL),
  SHOP: github,
  BEFORE: screen(before, "The shop before: its title is “Today in the shop”"),
  AFTER: screen(after, "The shop after: its title is “Fresh today”"),
  PATTERN: said.pattern,
  REASON: escaped(said.reason),
  UNEXPECTED: String(unexpected.length),
  JOURNEYS: [...unexpected, ...rest].map(row).join("\n"),
  STEPS: player.join("\n"),
  VARIANTS: variants.join("\n"),
};
/** Fills in __NAMES__, and refuses one that nobody knows. */
const filled = (text: string): string =>
  text.replace(/__([A-Z]+)__/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`Nothing is called __${name}__.`);
    return value;
  });

for (const file of ["index.html", "404.html", "agents.md", "llms.txt", "robots.txt"]) {
  writeFileSync(join(out, file), filled(readFileSync(join(root, "src", file), "utf8")));
}
writeFileSync(
  join(out, "styles.css"),
  `${readFileSync(join(root, "src/styles.css"), "utf8")}\n${rules.join("\n")}\n`,
);
for (const file of ["page.js", "preview.png"]) cpSync(join(root, "src", file), join(out, file));
cpSync(join(top, "integrations/agents/instructions.md"), join(out, "instructions.md"));

const font = dirname(
  fileURLToPath(import.meta.resolve("@fontsource-variable/schibsted-grotesk/package.json")),
);
cpSync(
  join(font, "files/schibsted-grotesk-latin-wght-normal.woff2"),
  join(out, "fonts/schibsted-grotesk.woff2"),
);
cpSync(join(font, "LICENSE"), join(out, "fonts/LICENSE.txt"));

// The demo is the viewer as it is, next to the recordings. Only what it may read goes along.
const demo = join(out, "demo");
const viewer = dirname(fileURLToPath(import.meta.resolve("@goldenflows/viewer")));
cpSync(viewer, demo, { recursive: true, filter: (path) => !path.endsWith(".map") });
cpSync(join(viewer, "icon.svg"), join(out, "icon.svg"));
for (const entry of readdirSync(store, { recursive: true, withFileTypes: true })) {
  const path = join(entry.parentPath, entry.name).slice(store.length + 1);
  if (entry.isFile() && isReadable(path)) cpSync(join(store, path), join(demo, "data", path));
}
writeFileSync(join(demo, "data", paths.projectList), '{"schema":2,"projects":[]}\n');
console.log(`The page is in ${out}. See it: pnpm --filter @goldenflows/landing serve`);
