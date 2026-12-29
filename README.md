# Golden Flows

Records what an app looks like, journey by journey, and shows what changed: what an agent did, what
broke, and how the product works now. [PLAN.md](PLAN.md) has the why, the design and the order of work.

**[See the live demo](https://goldenflows.web.app)**

**Status: phases 1 and 2 are done.** Flows are recorded from Flutter, stored with their history and shown
by the viewer. A pull request is held against what it said it would change, in CI and on your own
computer. A shared site can be hosted on Firebase, and projects publish to it from GitHub with a key. All of it runs
for real, on a small app so far: expect changes before 1.0. Next is phase 3: the view for product owners.

## Use it in a Flutter app

You need Flutter 3.35 or newer, on macOS or Linux. Add the SDK:

```bash
flutter pub add dev:goldenflows
```

and run the command with Node 22.18 or newer. Without Node, it is also
[one file](docs/quick-start.md#1-get-the-command) that needs nothing else.

```bash
npx goldenflows init
```

The [quick start](docs/quick-start.md) goes on from here to your first flow in a browser.
**Is an agent doing it?** Tell it: `Read https://goldenflows.web.app/agents.md and add Golden Flows to this app.`

To show the flows to colleagues, [host them](deploy/firebase/README.md) on your own Firebase project with
`npx goldenflows host`. There are also [the guide of the SDK](sdks/flutter/README.md),
[naming flows](docs/naming-flows.md), which decides how much a report can tell you, and
[reading a report](docs/reading-a-report.md).

## Work on it

You need Node 24, and [FVM](https://fvm.app) or the Flutter version in `.fvmrc`.

```bash
corepack enable     # once: makes pnpm available at the version this repo uses
pnpm install
pnpm demo           # records a small shop at six versions and opens it (a minute the first time)
pnpm check          # everything CI checks
pnpm practice       # judges pull requests that do right and wrong things to the demo
pnpm emulators      # runs the shared site on Firebase's emulators and tests it (needs Java 25)
pnpm binary         # makes the CLI as one file that needs no Node
pnpm npm-package    # makes the package for npm, and tries it
pnpm record         # records the demo as it is now: a running `pnpm demo` shows it as a draft
```

The viewer's tests need a browser once:
`pnpm --filter @goldenflows/cli exec playwright install --only-shell chromium`.

`node scripts/version.ts 0.3.0` sets the version everywhere. [Releasing](docs/releasing.md) has the rest.

## What is where

| Folder                                                     | What it is                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------- |
| [`spec/`](spec/README.md)                                  | The format: schemas, and samples every SDK and tool has to agree on |
| `packages/core`                                            | Reads, checks and upgrades documents of the format. No file access  |
| `packages/store`                                           | Keeps builds in a folder or a bucket                                |
| [`packages/cli`](packages/cli/README.md)                   | `goldenflows`: check, build, compare and open flows                 |
| `packages/npm`                                             | The package on npm: the command and `goldenflows host`              |
| [`apps/viewer`](apps/viewer/README.md)                     | The site people look at                                             |
| `apps/landing`                                             | The public page, with the demo                                      |
| `apps/gateway`                                             | Hands the site out only to who has a rule, and takes in new flows   |
| [`deploy/firebase`](deploy/firebase/README.md)             | Hosts it on Firebase, for the people you let in                     |
| `integrations/`                                            | Workflows for GitHub, and instructions for agents                   |
| [`sdks/flutter`](sdks/flutter/README.md)                   | Records flows inside `flutter test`                                 |
| [`examples/flutter_demo`](examples/flutter_demo/README.md) | A small shop that uses the SDK like any project would               |
| `docs/decisions/`                                          | Why things are the way they are                                     |

[MIT licence](LICENSE).
