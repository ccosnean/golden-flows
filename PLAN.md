# Golden Flows

A tool that records what an app looks like, journey by journey, and shows what changed. **"Today"** marks behaviour the current tool already has and that must not get lost. **"New"** marks additions.

## 1. Why we are building it

In this order. When two ideas compete, the higher goal wins.

1. **See what an agent did.** Agents write most of the code. A person should see the result as screens, before and after, without running the app.
2. **Catch regressions and out-of-scope changes.** If an agent was asked to change cards, nothing in payments may change unnoticed.
3. **Know the product.** A product owner opens the site and sees how something works now, with its edge cases, feature flags, account states and data already in the screenshots.

### What done looks like

- A pull request opens with "3 flows changed as expected, **1 changed that should not have**", and one click shows it.
- An agent can't hide a change by regenerating pictures, deleting a flow or editing the check.
- A product owner answers "what happens if the account is under review?" alone, in under a minute.

### Principles

- **The machine that judges is not the machine that made the change.** CI records and compares; pictures from an agent's laptop are never the proof.
- **Be honest about blind spots.** What has no flow is shown as "not recorded", never as "fine".
- **The format is the product.** SDKs, CLI, viewer and CI meet only at a versioned file format.
- **SDKs only write files.** They have no network, git or token code.
- **What is recorded never changes; everything else can be rebuilt:** history, comparisons, search.
- **No company, product or repo names in the codebase.** Those live in each project's config.
- Recording works offline, and a build appears all at once or not at all.

### Not in scope

- Hosted SaaS, billing, running apps on real devices, and replacing Figma or Maestro.
- Business logic with no visible effect. Unit tests still own that.

## 2. Architecture

`test + SDK → flow folder → CLI → store (folder or bucket) → viewer`

- **Local:** `goldenflows serve`, for a person or an agent on a laptop.
- **Shared site, hosted entirely on Firebase:** a static viewer, a small sign-in gateway and a private bucket. One site shows several projects, and every pull request gets a preview. **This covers all three goals. The only thing in a database is the keys, and who may sign in.**
- **Server:** only if we later need comments or sign-off inside the tool (section 13).

### The store

Everything is an object named by the SHA-256 of its content, like git:

- **Picture**, **flow document** (one flow in one variant), and **build** (git facts, renderer, coverage, list of flows).
- **Refs** are the only things that change: the main line, open pull requests, releases.
- **Index:** history and search data. `goldenflows reindex` rebuilds it.
- An unchanged flow costs one line in a new build. A later server can use the same objects.

### Stack

- **Core and CLI:** TypeScript, so history, step matching and picture comparison are written once and also run in the browser. The CLI is a single binary, so Flutter repos need no Node.
- **Viewer:** React and TypeScript, built with Vite into static HTML, CSS and JavaScript. TanStack Router keeps every filter and version in the address. Tailwind for styling, Radix only for menus and dialogs. No server rendering and no state library.
- The viewer is built once and **loads flows from storage as they are needed**: a small list first, a flow's history when opened, pictures when visible. New flows never need a new build of the site.
- It stays light: at most 150 KB of compressed JavaScript on first load, checked in CI.
- **Gateway:** TypeScript. Its rules don't depend on Firebase; a thin wrapper connects them.
- **Flutter SDK:** Dart. **Web SDK:** TypeScript, on Playwright.
- **Storage adapters:** local folder and Firebase Storage. Others can be added behind the same interface.
- CI compares pictures for the report; the viewer computes the detailed differences in the browser (today), in a web worker.

### Hosting on Firebase

`browser → Firebase Hosting → gateway function (Firebase Auth) → private Firebase Storage bucket`

- `deploy/firebase` holds the config, rules, setup steps and deploy script. **Everything needed to host it yourself is in the repo;** the Firebase project and bucket are values you fill in, and who may sign in is set on the site.
- **The Firebase Emulator Suite runs the whole thing locally** (Hosting, Functions, Auth, Firestore, Storage). Our own tests use it, so no cloud project is needed until the first real deploy.
- The bucket's rules refuse every direct read. Files are reachable only through the gateway.
- Two separate deploys: the **site** when its code changes, and the **flows** on every merge and pull request, sent by each project to the API of the site.

### Repo

One monorepo, because the file format connects every part. pnpm workspaces and Turborepo run it; FVM pins Flutter. Dart projects join through a small `package.json` that calls Flutter.

- `spec/`: format schemas and conformance samples
- `packages/core`, `packages/store`, `packages/cli`
- `apps/viewer`, `apps/gateway`
- `sdks/flutter`, `sdks/playwright`
- `examples/flutter_demo`, `examples/web_demo`: small apps with made-up data that use the SDKs the way any project would
- `apps/landing`: the public page, with the demo. The SDK is on pub.dev, and the command, with `goldenflows host`, on npm. Both are called `goldenflows`.
- `integrations/github`: actions and workflow templates. `integrations/agents`: instructions agents load to write and check flows
- `deploy/firebase`
- `docs/`, with a short note for each big decision
- One version number for the whole repo. Pull request recordings and stability tests are never cached.

### Production bar

- Strict TypeScript and Dart analysis with no ignored warnings. Tests are written with the code.
- One command, `pnpm check`, runs format, lint, types, tests and builds. CI runs the same command.
- Errors say what is wrong and how to fix it. Exit codes are stable. Nothing fails silently.
- Pinned dependencies and actions, a changelog, and docs written with the feature.

### The demo apps

**Everything up to v1 is built and proven inside this repo.** Existing projects are not changed before v1.

- **Flutter demo:** a small shop with sign-in, a product list, a product page, a cart and checkout. About 10 to 15 flows.
- They cover what the SDK must handle: happy and error paths, an empty list, a failed request, a flag on and off, two account states, a scroll, an endless loader, a repeated screen, a known issue, two device sizes.
- It depends on the SDK like an outside project and uses no internals. If something is awkward there, the SDK gets fixed.
- **Web demo:** the same shop on the web, smaller, added in phase 4.
- **Practice pull requests:** a scripted set that plays an agent doing the right thing and the wrong thing. They test the guard and double as a live demo.

## 3. Data model

Hierarchy: **project → build → flow → variant → step → picture**.

### Flow (today)

- `feature`, `name`, `title`; the address is `<feature>/<name>`, lowercase snake_case.
- `kind`: happy or unhappy, shown as _Happy path_ / _Error path_. Off flags, empty lists and backing out still count as happy.
- `flags`: only feature flags the flow varies on. They show which flows to delete with a flag.
- `tags`: lowercase-kebab. New: an optional allowed list per project.
- `entry`: how to reach the first screen, including the account needed.
- `outcome`: how it ends for the user when the last screen doesn't say.
- New: `renamedFrom`, so a renamed or moved flow keeps its history.

### Conditions (new)

- **What the screens are based on, as data instead of prose:** for example `account: under review`, `data: no cards yet`, `Face ID: fails`.
- Written by the test's own setup wherever possible, so they can't drift from what was recorded. `entry` stays as the readable text.
- Shown on the flow, searchable and filterable, next to feature flags. They do not create history.
- A project can give its values readable names and an allowed list.

### Variant (new)

- One option of every **axis** the project names: screen, theme, language, browser, or its own such as text size. An option says once what it sets, and every reader checks that variants were recorded that way, so a label can't stray from the picture.
- Named after the options that aren't the first of their axis (`tablet-dark`), so adding an axis keeps every history.
- **Each variant has its own steps, action texts, hotspots and history.** A language changes the action text and a small screen can add a step, so variants can't share them.
- Title, kind, flags, tags and owners belong to the flow. They come from the project's default variant.
- The viewer shows one card per flow, and on its page a control per axis. Combinations that aren't recorded lead to the closest one. A project with one variant never sees the concept.

### Step (today)

- `name` says what the user sees. Steps are matched between versions by name, in order; names can repeat within a flow.
- `image`, and the one `action` that leads to the next step (never on the last).
- **One action per screen is part of the format**, so the walkthrough stays clickable. A middle step may have none. Older history has steps with several: they are joined into one when read.
- `note`: what the picture doesn't show. `problem`: a known issue on that screen.
- `hotspot`: where the action happens, as fractions of the picture (0 to 1), cut to the screen and rounded to 4 places. Actions such as scroll or wait have none.

### Additions (new)

- **Structured actions:** `text` as shown, plus optional `type`, `target` and `value`, and the `hotspot` that belongs to it. Old plain texts are upgraded when read. History compares the text.
- `source`: the test file. No line number, because it would change the flow whenever something above it moves. `owners`: team or people. `links`: ticket, design file.
- `meta`: free key/value data, stored and searchable but never interpreted.
- Known issues can carry a ticket link and status.

### Build (new; replaces today's "version")

- Commit, branch, author, date, message, pull request number and link, CI run link, SDK name and version.
- **Position:** the first-parent commits since the last build the store knows.
- **Coverage:** which variants ran, and whether each was complete or partial.
- **Renderer:** a family such as `macos/flutter-test` or `linux/chromium`, plus exact versions.
- Who made it when known: a person or an agent, with a link to the task.
- Draft, for local work.
- Label (today): release tag, else pull request number, else short commit.

### When two pictures are the same (new)

- Today compares file bytes, so a new PNG encoder would look like a changed screen. New: the CLI also hashes the decoded pixels, and history uses that hash.
- Matching is exact. A tolerance would let small changes add up unseen; noise is fixed in the recording environment instead.
- Pictures are compared only within one renderer family. Across families the viewer says so and compares steps and actions only.
- A new version within a family (a Flutter or Chrome upgrade) is marked on the build, so a mass change can be explained and folded away.

### Rules to keep (today)

- A flow gets a new history entry only when its title, entry, steps, actions or pictures change.
- Kind, flags, conditions, tags, notes, problems, outcome and hotspots do **not** create history. Later additions are shown on the entry they repeat.
- Kind, flags, conditions and tags come from the newest version and apply to the whole history. New: newest _on that line_, so a pull request never changes what main shows.
- A removed flow keeps its history and is marked removed from that build on.
- Pictures are named by content: the same picture is stored once **per project**.
- Data that breaks the model is refused with a readable list of problems.
- Reference checks: unique ids, history oldest first, every reference exists, every flow existed at least once.
- Old formats stay readable. A format change must not create false history.
- Links from data are only followed if http(s), and all text is escaped.

## 4. The guard: what changed, and was it supposed to?

This serves goals 1 and 2. It is the biggest addition to today's tool.

### The gap today

- Pictures are compared only on one operating system, and CI runs on another. **CI passes even when screens changed and nobody regenerated the pictures.**
- The preview runs only when flow files change, so that case also produces no preview.
- An agent that regenerates pictures makes its own test pass. Only a careful reader of the preview would notice.

### How it works

1. **Record.** CI records every flow of the pull request in one pinned environment. This job runs the agent's code, so it has no secrets and can publish nothing.
2. **Judge.** A second job, **always taken from the main branch**, compares the recording with main's. It publishes the preview and writes the report. A pull request can't change its own judge.
3. **Report.** Results in the pull request, worst first.

- The comparison is the pull request's latest commit against the point where it left main, so other people's merges never show up as the agent's changes.
- After each merge, main is compared with the previous main. A change no pull request showed raises an alert.
- It runs on every pull request that touches code, not only on ones that touch flow files. A project can list paths that never affect screens, such as docs.

### Scope: what may change

- The task states it before the work starts, as flow patterns: `cards/*`, `payments/create_link_*`, or `none` for a refactor.
- It is written in the pull request description. An agent may propose a wider scope with a reason; the report then shows **"scope widened"** with both versions.
- With no scope given, every change is listed as "not declared", and nothing is called expected.

### What the report says

- **Unexpected change:** outside the scope. Always first.
- **Protection reduced:** a flow or step removed, a flow that didn't run, a new mask, a known issue removed without a visible change, or an edit to the recorder, test data, tool config or workflow.
- **Expected change:** inside the scope, with the agent's one-line reason.
- **Expected but unchanged:** the agent said it would change something, and no screen shows it.
- **New flows**, and **blind spots:** screen code changed but no flow shows a difference.

### It reports, it does not block

- **The tool never blocks a merge.** It says what changed and what was unexpected, and the pull request stays mergeable.
- The result is also written as data (`report.json`) next to the preview: verdict, scope, each change and its pictures.
- **Later:** a separate reviewing agent reads that data and the pictures, and decides. It is not the agent that made the change. How it decides, and what it may do, is planned then.

### Keeping it trustworthy

- False alarms would kill this, so stability is measured: main is recorded twice on a schedule, and any flow that differs with the same code is marked **unstable**.
- Unstable flows are listed apart from real changes. Their number is visible and must go down.
- An upgrade of Flutter, Chrome or fonts goes in its own pull request with the scope `*`.

### For the agent itself

- `goldenflows check` runs before the agent says it is finished: same report, as text or JSON, with an exit code.
- It records both sides on the same machine, so laptop fonts don't matter, and can be limited to some flows.
- `--sheet` writes one before/after picture per changed flow, which an agent can open and look at.
- `goldenflows instructions` tells agents how to write a flow, run the check, explain each change, and never widen the scope silently. It is `integrations/agents/instructions.md`, at the version that is installed.

## 5. Recording and publishing

### Where pictures live

- **Recorded by CI (default, new):** the store holds the pictures and main's recording is the reference. Nobody commits or regenerates pictures.
- **Committed to git (today):** still supported. It gives history through `import-git` and works offline. CI recording can run next to it, so a project can move gradually.

### Publishing

1. Validate the flow folder, hash it, collect git facts.
2. Send only the objects this project is missing. The receiver checks each hash.
3. Write the build, then move the ref. Until then nobody sees anything.

- **Partial builds:** a missing flow counts as removed only if the build fully covers its variant. Running one test locally must never "delete" the rest.
- **CI shards:** `build` takes the parts together, with `--shards` for how many there should be. A missing one makes the build partial, never "all fine".
- **Retries:** the same content gives the same objects. If a commit is recorded again, its latest complete build wins.
- **Order:** main history follows first-parent commit order, not upload order. A rewritten main branch is shown as a break.
- **Baseline:** the nearest ancestor with a complete build in the same renderer family. If there is none, the judge records it or says so; it never shows everything as new.
- **Releases:** a tag is shown on the nearest build at or before it, because many tags sit on commits that changed no flow. Tag patterns define which releases are live.
- **Shallow clones:** stops with the exact fix (`fetch-depth: 0`) instead of guessing.

### All SDKs

- The same concepts: `flow`, `given(conditions)`, `start(entry)`, `step`, `tap`, `type`, `action`, `note`, `problem`, `outcome`.
- **Output is a folder:** `flow.json` and pictures per flow, plus one `bundle.json` with renderer and variants. Coverage is added by the CLI, because a single test can't know whether the whole suite ran.
- **One action per step** (today): a second action before the next step fails, at the line that does it.
- Actions after the last step fail; actions before the first step belong in `entry` (today).
- An action whose target can't be located gets no hotspot, and never fails the test (today).
- Masks for regions that can't be made stable (new). Every mask is visible in the viewer.
- **Only made-up data, and no live backend** (today): a flow that reaches a real server fails.
- Every SDK must reproduce the conformance samples in CI.

### Flutter

- `flowTest(...)` and `FlowRecorder`, on plain `flutter_test`.
- Hooks for what is app-specific: app wrapper, theme, fonts, image preloading, start and stop, and conditions read from the app's own test setup.
- Today: fixed cursor, endless-animation mode (`settle: false`), unmounting so timers don't leak, 393×852 default size. New: device presets and variants.
- Font rendering differs by OS (today): with committed pictures, compare pictures and hotspots only on the chosen OS, and everything else everywhere.
- With committed pictures: writes `flow.json` and a readable `README.md` per flow, and fails when they are out of date (today).

### Web: Playwright

- `flow.step`, `flow.tap`, `flow.fill`; hotspots come from the element's box.
- Freezes animations, caret, clock and random values; waits for fonts and network.
- **Fixed data is part of the SDK:** API answers and feature flags come from fixtures, and unanswered requests fail the flow with their address. Without this, web pictures are never stable.
- Playwright projects map to variants. A recording container pins browser and fonts.

### CLI

- Working: `init`, `serve`, `check`, `stable`, `instructions`, `validate`. In CI: `build`, `report`, `describe`, `merged`, `close`, `release`. For the store: `diff`, `import-git`, `reindex`, and later `gc` and `purge`.
- `serve` shows uncommitted flows as a draft version and listens only on this machine (today).
- Choose the range by last N commits or since a tag (today).
- `diff` prints changed flows between two refs as Markdown, for offline use (today's gallery).
- `import-git` rebuilds full history from committed pictures without re-rendering (today's approach).

## 6. Viewer: keep every one of these (today)

### All flows

- Grouped by feature with counts; cards show title, chips, the first 6 screens and "+N".
- Search over titles, names, steps, actions, notes, tags and flags. Quotes match a phrase, hits are highlighted, and matching steps show under the card.
- `/` focuses search.

### Filters

- Journey, known issues, feature, tags (any or all), feature flags.
- Each option shows how many flows it would leave; options with none are disabled.
- Removable chips for active filters, and clear all.
- Sidebar resizes by drag or keyboard, double-click resets; width and folded sections are remembered.
- Scroll position and keyboard focus survive a filter change. On a phone the panel sits behind a button.

### One flow

- Screens first; walk through, variants, versions and what it is based on stay beside them. On to the next flow of the list you came from.
- Screens in order with actions, notes and known issues; "Same screen as before" when nothing changed.
- Version picker, number of versions, "unchanged since", link back to the feature.
- A removed flow says when it was removed and links to that change.

### Compare

- Pick before and after. Side by side with changed areas outlined, slider, or highlighted pixels.
- Percentage of the screen changed and number of areas; nearby changes merge into one area.
- Steps are matched by name in order, so an inserted step shows as new instead of shifting the rest.
- Statuses: new, removed, screen changed, action changed, notes changed, no change.
- Changed actions show old and new; changes to the start are shown.
- Unchanged screens are hidden, with a switch to show them. Differences load only near the screen.
- Says so when only the title, start or outcome changed, and when two pictures turn out identical.

### What changed

- Any two versions; quick picks: latest change, since last release, everything.
- Totals for changed, new, removed and same; versions in between with links; same filters as the flow list.
- **New:** show only what changed, only what is new or only what was removed (`1` to `4`). Each card shows the changed screens, before and after.

### Pull requests (new)

- **A pull request is a place to go to and come back from.** The button at the top right (`P`) lists them, open ones first, with what each changes and a link to GitHub. `⇧P` goes back to main.
- All of the viewer works inside one: flows, search, filters, walk through, compare. The pull request is the first part of every address, so no link can lose it. The top bar is highlighted while someone is in one.
- Switching while looking at a flow stays at that flow, when it is there too.
- It is compared with main as it was where the pull request left it. Merged and closed ones can still be opened.

### Walk through

- One screen at a time, with its one action beside it. Doing it, on the picture or beside it, moves on.
- The picture is shown as it is. Pointing at the place or at the action shows a border, pressing fills it, and a click that misses shows the place for a moment.
- Arrow keys and Esc, a progress bar with known issues marked, entry on the first screen, outcome on the last.

### Keyboard

- Everything works without a mouse, with the keys Linear uses where it has them: `/` or ⌘K search, `J` `K` flows, Space walk through, `F` filter, ⇧F and ⌥⇧F remove filters, Esc back. Arrows move between screens, `1` `2` … change variants, `[` `]` go to older and newer versions. `?` lists what works on the page, and can switch letters off.
- Two keys that belong together lie next to each other, and their buttons are in the same order as the keys.
- A control with the focus keeps only the keys it can't do without. One that was clicked gives the focus back.

### Everywhere

- The full state is in the address, so any view can be shared. Back leaves the page rather than undoing each click.
- Light and dark, reduced motion, phone layouts, keyboard and screen-reader labels, not indexed by search engines.
- Clear error pages for missing data, invalid data and wrong model version.
- The project name, flow count, latest version and update date are always visible. All addresses are relative, so a site works under any path.

## 7. Viewer: new

### Pull request page (goals 1 and 2)

- Builds on the pull request view in section 6. Adds task and scope, and the report from section 4 in the same order.
- Each change shows before and after with the changed areas outlined, the agent's reason, and a link to the full flow.
- Keyboard stepping through changes with "seen" marks, because one change can touch dozens of flows.
- Changes that look the same in many flows, such as a new header, are grouped: look once, not forty times.

### Product view (goal 3)

- **The home page answers "how does it work now?"**: features in plain words, each with its flows. Versions and commits stay out of the way.
- **Live or next:** switch between the latest live release and main. Live is the default, so nobody mistakes unreleased work for the product.
- **Same journey, different conditions, side by side:** account verified or under review, flag on or off, empty or full.
- Filters for conditions and flags next to today's filters. Search also covers conditions.
- **Not recorded:** each feature can list known cases without a flow. An empty search says "not recorded", not "doesn't exist".
- A link that always shows the current version, for tickets and docs, and a link to one fixed version.
- Each flow says which release and date it was recorded from.

### Later UI round

- Visual redesign with a small design system.
- Questions in plain language, answered with links to the flows that prove it. The same data is offered to agents through an MCP server.
- Live state of feature flags from the flag provider, so the site can say which side customers see.
- Saved views; watch a feature; Slack notifications.
- Coverage: features with no unhappy flow, stale flows, open known issues, flows per flag.
- Flow map: flows that share screens, joined as a graph.
- Design comparison: a Figma frame next to the real screen.
- Export to PDF, video or GIF; embeds for docs and tickets.
- With a server: comments on a screen, sign-off inside the tool, QA runs saved per person and device.

## 8. Access and security

- Everyone a rule lets in can view everything; no roles are needed for the three goals.
- Google sign-in, then a rule: a whole company (`*@example.com`) or one person. An owner changes the rules on the settings page, for one project or all ([decision 14](docs/decisions/0014-who-may-sign-in.md)). The session cookie is HttpOnly, Secure and SameSite, lasts until you sign out, and you land on the address you asked for (today).
- Pictures and data go through the same check as pages, and only private caching is used (today).
- Every publish checks that the address refuses visitors without a login, and fails if it doesn't (today).
- **Publishing rights:** programs publish through the API of the site, with a key that an owner generates on the settings page of a project. It is for that project only, shown once, and refused as soon as it is retracted ([decision 15](docs/decisions/0015-programs-publish-with-a-key.md)).
- The judge treats the recording as untrusted: it never runs code from it, accepts only PNG, WebP and JSON that match the format, and limits sizes and counts.
- Pull request number and commit come from GitHub, never from the recording. Forks are not supported.
- Strict content security policy, no third-party scripts, path-climbing refused, all text escaped, only http(s) links followed.
- **Purge:** `goldenflows purge <picture>` removes a picture that should not have been recorded and leaves a marker, so history stays valid. With committed pictures it also says the file is still in git.
- Dependency scanning, and actions pinned by commit.

## 9. GitHub integration

- `flows-recording.yml`: the one place that sets up the project and records it, with no rights. The others use it.
- `flows-main.yml`: on merge, record, publish, and compare with the previous main.
- `flows-record.yml`: on a pull request, record. No secrets.
- `flows-judge.yml`: runs after it from the main branch: compare, publish the preview, report. Also when the description is edited, and when a pull request is closed.
- `flows-release.yml`: on a tag, record the release. `flows-stable.yml`: every night, record main twice.
- `goldenflows init` writes them. They are thin wrappers over the CLI.
- **The report** sits between markers in the pull request description: verdict, counts, link, folded list (first 40 per kind, then "and N more"). The rest of the text is untouched, and re-runs replace the block (today).
- "No flow changed" without a link when nothing did (today). New pushes cancel older runs (today).

## 10. Operations

- Firebase Hosting, one function and a bucket; nothing else to run.
- Main builds and releases are kept; previews go when the pull request closes. Unused objects are deleted after a safety delay, with a dry run.
- The index can be rebuilt from the store, and that is tested.
- **Recording time is a budget:** measured in phase 5 on a generated project of 300 flows, with shards as the first lever. Suggested target: the report arrives within 10 minutes.
- The viewer loads a list first and each flow's history when opened. Test with 5,000 flows and 5,000 builds.

## 11. Quality

- Unit tests for `core`, including today's cases: inserted steps, repeated names, commentary-only changes, removed then returned flows.
- **Sabotage tests for the guard:** a change out of scope, regenerated pictures, a deleted flow, a skipped test, a hidden mask, an edited workflow, a missing shard. Each must be reported.
- History tests: the same builds in any order, with retries and late arrivals, give the same history.
- Conformance samples run by every SDK and the CLI.
- Both demo apps publish for real, and the viewer is checked with our own Playwright SDK.
- Accessibility and load tests. Docs: quick start, writing good flows, reading a report, a one-page guide for product owners.

## 12. Order of work

Each phase ends with something that runs in the demo. No existing project is changed before v1.

0. **Foundations:** clean repo with the reusable code brought in and all names moved to config, format v2, conformance samples, a first Flutter demo with three flows.
1. **Core, CLI and viewer (done, version 0.1):** `validate`, `serve`, `diff`, `import-git`, `build`; section 6 in the viewer. _Done when the demo can be browsed with its history and section 6 is ticked off line by line. Also a one-time, read-only comparison: today's tool and the new one give the same result from a local copy of a real project._ On 23 Dec 2026: 328 flows at 66 versions, 14,818 states, no difference; one extra version in today's history came from an unused picture that was deleted.
2. **Flutter SDK and the guard (done):** the SDK as a package, the full Flutter demo, CI recording, judge, scope, report, `check`, agent instructions, gateway and hosting tested on the Firebase emulators, pull request page. _Done when every practice pull request gets the right verdict, a real agent has completed five tasks on the demo using only the instructions, and 50 recordings of the same code show no difference._ On 23 Dec 2026: 16 of 16 verdicts right, five of five tasks done, 50 recordings the same. The workflows ran step by step against a stand-in for GitHub, and the site on the emulators; neither has run in the cloud yet.
3. **The product view:** conditions, live or next, side-by-side conditions, not-recorded list. _Done when a product owner answers ten questions about the demo without help._
4. **Web:** Playwright SDK, fixed data, container, web demo, both demos on one site. _Done when the web demo passes the same practice pull requests._
5. **Hardening:** cleanup, purge, rebuild, load test with a generated project of 300 flows, docs, security review. **This is v1.**
6. **Migrations, after v1:** the Flutter project first, then the web project. Each starts next to its current setup. _Done when two weeks of real pull requests give almost no false alarms._
7. **UI round:** the later list in section 7, planned with you.

## 13. Server: only if needed

- Build it when one of these is real: comments or sign-off inside the tool, or a store too big for static files.
- It would be one Docker image with Postgres, the same objects and the same viewer, plus roles (admin, project admin, reviewer, viewer), tokens, an audit log and an API.
- Until then, review happens in GitHub, where the code review already is.

## 14. Main risks

- **False alarms.** One pinned environment, exact pixel matching, unstable flows measured.
- **False confidence.** Blind spots and unrecorded cases are always shown.
- **An agent working around the check.** Separate judge, reduced-protection report, sabotage tests.
- **Slow pull requests.** A time budget and shards.
- **Too many changes to look at.** Scope first, grouping, worst first.
- **Web data is harder to fix in place than it looks.** The web demo proves the approach; the first real project starts with a feature that already has mocked data.
- **Rewriting working code.** Phase 1 is compared with today's output.
- **A demo is kinder than a real app.** v1 is proven on small apps, so the first migration will find problems. It runs next to the old tool, and fixes go into the SDK.
