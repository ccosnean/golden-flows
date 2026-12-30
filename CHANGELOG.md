# Changelog

One version covers the whole repo. The format is numbered separately, in every document's `schema`.

## Next

- **The command isn't in a release as one file without Node anymore.** Use `npx goldenflows`, with Node 22.18 or newer.

## 0.4.2

- **A pull request that changes no flow is left alone:** no report or link in its description, no note after the merge, and it
  isn't in the list on the site. There still is one when a screen isn't checked anymore or a flow failed.
  **For a project that is there already:** run `npx goldenflows init --tool … --force`.
- A merge into `main` of this repository deploys the public page, and one with a new version releases it on npm, pub.dev
  and GitHub.

## 0.4.1

- The open pull requests of the public demo stay open when its history is written anew.
- Viewer: a pull request starts with its screenshots. What was meant to change and what isn't checked anymore is in
  **Details**, one line that is closed until you open it, in plainer words and with each reason once.

## 0.4.0

- **Two workflows instead of six**, named after what they do: `goldenflows-check-pull-request` takes screenshots, compares
  them and writes the report. `goldenflows-update-site` publishes after a merge and marks releases.
  **For a project that is there already:** run `npx goldenflows init --tool … --force`. It writes the two, keeps steps you
  added before `setup`, and removes the six old ones. The check is still called `flows`.
  Dependabot needs `GOLDENFLOWS_API_KEY` among its own secrets now, or its pull requests get no report.
- **Name the branch the site shows:** `"branches": ["dev"]` in `goldenflows.json`, or `init --branch dev`. Reports and
  messages say its name. A pull request from that branch to another one isn't compared, and its check says so.
- Nothing is recorded at night anymore. `goldenflows stable` still finds flows that differ from themselves.
- The pull requests and commits in the public demo are real ones, on [GitHub](https://github.com/ccosnean/corner-shop).
- The public page and its demo are never an old copy that a browser kept.

## 0.3.0

- **One name everywhere: `goldenflows`**, without dashes or underscores. It is the command, the packages on npm and
  pub.dev, `goldenflows.json`, the folder `.goldenflows/` and `GOLDENFLOWS_API_KEY`.
  **For a project that is there already:** use the new SDK, `package:goldenflows/goldenflows.dart`, and run
  `npx goldenflows init --tool … --force`. It renames `golden-flows.json` and writes the workflows again. The old names of
  the file, the key and the other variables are still understood, so a secret can stay as it is.
  The repository on GitHub has the new name too, and **GitHub doesn't redirect workflows**: until they are written again,
  they stop with "repository not found".
- **Nothing has to be cloned anymore.** The SDK is on pub.dev, `flutter pub add dev:goldenflows`, and the command on
  npm, `npx goldenflows`. The one file without Node is still in every release.
- **Host it with one command:** `npx goldenflows host` sets up your Firebase project and deploys the site. It replaces
  the scripts `set-up` and `prepare-site`, reads the same `site.json`, and says itself how long old builds are kept.
- [goldenflows.web.app](https://goldenflows.web.app): what it does, a live demo, and a guide for agents that add Golden
  Flows to an app.
- Viewer: the size and the theme don't change each other anymore, and stay as you picked them from flow to flow. What
  isn't recorded together can't be picked, and the page says so.
- A guide on [how expected is told from not expected, and why names decide it](docs/naming-flows.md), also for agents.

## 0.2.0

- Pull requests on GitHub show where they are: a check `flows` while one is recorded and compared, and a note
  after the merge until the site has it. Run `golden-flows init --tool … --force` to get the new workflows.
- A recording that is run again after the merge doesn't open the pull request again on the site.
- **Projects publish through the site, with a key.** An owner generates it in the settings of a project. It is
  shown once, is only for that project, and stops working as soon as it is retracted.
- The settings of a project also say who may see it. A rule can be about one project or about all.
- An owner can add a project on the first page of the site, with the steps to publish to it, and delete one with
  everything in it.
- The GitHub workflows need the secret `GOLDEN_FLOWS_API_KEY`, and `site` in `golden-flows.json`. The variables
  `FLOWS_STORE`, `FLOWS_IDENTITY_PROVIDER`, `FLOWS_PUBLISH_ACCOUNT` and `FLOWS_PREVIEW_ACCOUNT` are gone, and so
  are the accounts in Google Cloud behind them.
- The shared site: you stay signed in until you sign out. It used to be 12 hours.
  "Sign out" is in the list that the name of a project opens. When someone leaves, disable their
  account in the Firebase console too. Everybody has to sign in once more after this update.
- **For a site that runs already:** run `set-up` again with `--owner <your address>` and deploy, now with
  `,storage` at the end: the bucket is part of Firebase Storage, and its rules refuse everybody but the site. The function
  needs two more rights, and people whom a rule with a `*` lets in have to sign in once more.
- Viewer: the name of the project opens the list of projects, and the lists have no empty column anymore.
- A site with several projects opens with a card for each: some of its screens, how many flows and open
  pull requests it has, and when it last changed. Inside a project, `o` goes to another one.
- `diff`, `reindex` and publishing ask a site or a bucket only once for what never changes, and for more at a time.
- Viewer: when something in the browser stops its code, the page says so. It used to stay empty.
- The shared site: `set-up` makes everything a Firebase project needs, except the billing account. Without
  `--yes` it only says what is missing.
- The shared site: who may sign in is set by rules in Firestore, such as `*@example.com` or
  `robin@example.org`, and a change works within a minute. **`domains` in `site.json` is gone:** make each
  one a rule before you deploy.
- The shared site: a rule for a whole company only lets in accounts that its Google Workspace manages.
  Before, someone could get in with a private Google account that has a work address they had lost.

## 0.1.0

The first release.

- Format version 2: flows with variants, conditions and one structured action per
  screen, plus
  bundles, builds, refs, the index and histories. Flows of versions 0 and 1 are upgraded when read.
- `packages/core`: reads and checks every document of the format.
- Flutter SDK: `flowTest`, recording folders, committed pictures, variants.
- Flutter demo with eight flows in light and dark, and a history of six versions.
- CLI: `validate`, `build`, `release`, `diff`, `import-git`, `reindex` and `serve`.
- Viewer: all flows with search and filters, one flow with its versions and variants, and walking
  through it one screen at a time. Everything works from the keyboard; `?` lists the keys.
- Pull requests: `build --pull` keeps one next to main, and the viewer switches to any of them and
  back. "What changed" shows only what is new, changed or removed, there and between any two versions.
- Viewer: screens before and after, side by side, with a slider or with every changed pixel marked.
- The CLI as one file that needs no Node.
- `live` in `golden-flows.json` says which tags are releases that customers use.
- Variants are made of axes that a project names, such as screen and theme, and checked against them.
- A pull request says which flows it means to change. The report sorts every difference by that, worst
  first, and names what is checked less than before.
- `golden-flows check` gives the same report for work that isn't committed, with pictures before and after,
  and the error when a flow failed.
- `golden-flows stable` names flows that differ from themselves; reports set them apart.
- `golden-flows init` sets up a project and writes the workflows for GitHub. `golden-flows instructions` is
  for agents.
- `golden-flows merged` says when main became something no pull request had shown.
- Builds can be kept in a Google Cloud Storage bucket, and shown to colleagues on Firebase.
- Viewer: a pull request shows its scope, its report and the reasons, groups flows with the same change,
  and keeps which ones someone has seen.
- Flutter SDK: `masks` cover what can't be drawn the same twice, with a reason. `GOLDEN_FLOWS_ONLY`
  records some flows.
- Flutter SDK: works from Flutter 3.35 on. An app without a font of its own is drawn in the Roboto that
  comes with Flutter, instead of in blocks.
- Released under the MIT licence.
