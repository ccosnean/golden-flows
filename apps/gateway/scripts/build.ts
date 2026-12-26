// Puts together the folder that is the function: the gateway as one file, the viewer and the sign-in
// page. `deploy/firebase` fills in the settings of a site.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = fileURLToPath(new URL("..", import.meta.url));
const viewer = dirname(fileURLToPath(import.meta.resolve("@golden-flows/viewer")));
const out = join(root, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "login"), { recursive: true });

// Firebase installs its own two libraries where the function runs. Everything else is in the file.
const { version, dependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  version: string;
  dependencies: Record<string, string>;
};
await Promise.all([
  build({
    input: join(root, "src/firebase.ts"),
    platform: "node",
    external: [/^firebase-(admin|functions)/],
    output: { file: join(out, "index.js"), format: "esm", codeSplitting: false },
    logLevel: "warn",
  }),
  ...["login", "home", "settings"].map((name) =>
    build({
      input: join(root, `src/login/${name}.ts`),
      platform: "browser",
      output: {
        file: join(out, `login/${name}.js`),
        format: "esm",
        codeSplitting: false,
        minify: true,
      },
      logLevel: "warn",
    }),
  ),
]);
for (const file of ["page.html", "login.css", "site.css"]) {
  cpSync(join(root, "src/login", file), join(out, "login", file));
}
cpSync(viewer, join(out, "viewer"), { recursive: true, filter: (path) => !path.endsWith(".map") });
const of = (name: string): Record<string, string | undefined> => ({ [name]: dependencies[name] });
writeFileSync(
  join(out, "package.json"),
  `${JSON.stringify(
    {
      name: "golden-flows-site",
      version,
      private: true,
      type: "module",
      main: "index.js",
      engines: { node: "24" },
      dependencies: { ...of("firebase-admin"), ...of("firebase-functions") },
    },
    null,
    2,
  )}\n`,
);
