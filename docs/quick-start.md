# Quick start

From a Flutter project to its flows in a browser, on your own computer. Nothing is uploaded.

You need Flutter 3.35 or newer, on macOS or Linux, and a project in git. Windows isn't tested yet; WSL is
Linux.

## 1. Get the command

With Node 22.18 or newer there is nothing to install: write `npx goldenflows` wherever this guide says
`goldenflows`. Or install it once, with `npm install -g goldenflows`.

**Without Node**, take the one file that has everything inside:

```bash
platform=macos-arm64     # or linux-x64, linux-arm64
mkdir -p ~/.local/bin
curl -fsSL https://github.com/ccosnean/goldenflows/releases/latest/download/goldenflows-$platform.tar.gz |
  tar -xz -C ~/.local/bin
goldenflows --version
```

Not found? Then `~/.local/bin` isn't on your `PATH`: add `export PATH="$HOME/.local/bin:$PATH"` to
`~/.zshrc` or `~/.bashrc`. A Mac with an Intel processor has no such file yet, and needs Node.

## 2. Name the project

In the folder with your `pubspec.yaml`:

```bash
goldenflows init
```

It writes `goldenflows.json`, with the name people see and the command that records, and adds what is
recorded to `.gitignore`. Look through the file, and add
`"url": "https://github.com/<owner>/<repo>"` so pull requests are linked.

## 3. Record a journey

Add the SDK:

```bash
flutter pub add dev:goldenflows
```

Write a first flow, in `test/flows/home/open_flow_test.dart`. Put your own package and widget in it. It is called
`home/open`, after its folder and its name. [Choose those with care](naming-flows.md): later they say what may change.

```dart
import 'package:goldenflows/goldenflows.dart';
import 'package:my_app/main.dart';

void main() {
  flowTest('open', title: 'Open the app', kind: FlowKind.happy, (tester, flow) async {
    await flow.start(const MyApp(), entry: 'Open the app');
    await flow.step('home');
  });
}
```

To go on to the next screen, import `package:flutter_test/flutter_test.dart` for `find`, and add
`await flow.tap(find.text('Settings'), 'Settings');` and `await flow.step('settings');`.

Then record:

```bash
rm -rf .goldenflows/recording
GOLDENFLOWS_OUT=$PWD/.goldenflows/recording flutter test --tags flow
goldenflows validate     # says what is wrong with the recording, if anything is
```

With FVM, write `fvm flutter` here and in `record` and `setup` of `goldenflows.json`.

An app that talks to a server, or needs a sign-in, has to be given made-up data: see
[the guide of the SDK](../sdks/flutter/README.md). It also has screens, themes and languages.

## 4. Look at it

```bash
goldenflows serve
```

The recording shows as a draft. Record again and reload: what is different from the stored builds is
marked. Press `?` for the keys.

## 5. Keep it

```bash
goldenflows build --complete              # the flows of this commit, of the branch you merge into
goldenflows build --complete --pull 21    # or what pull request 21 would make of the product
goldenflows diff --pull 21                # what it changes, as Markdown
```

`--complete` says that all flows were recorded. Only then does a missing one count as removed.

## 6. Check work before it is done

```bash
goldenflows check --scope "checkout/*: The cart says what delivery costs" --sheet /tmp/flows
```

It compares your work with where it left the branch you merge into, and says what changed that you didn't name.
Agents do the same: put "Before you change the app, run `goldenflows instructions` and
follow them" in `AGENTS.md` or `CLAUDE.md`.

## 7. Share it

[`deploy/firebase`](../deploy/firebase/README.md) hosts the flows for your colleagues. Is there such a site
already? Then ask an owner of it for a project and a key, and:

1. Add its address to `goldenflows.json`: `"site": "https://my-flows.web.app/corner-shop/"`.
2. Keep the key as the secret `GOLDENFLOWS_API_KEY` of the repository.
3. `goldenflows init --tool ccosnean/goldenflows` writes two workflows. Commit them in a pull request and merge it:
   that publishes the first version.

| Workflow                         | What it does                                                                                         | When                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `goldenflows-check-pull-request` | Takes the screenshots, compares them with your branch, and writes what changed into the pull request | A pull request is opened, gets new commits, is edited or closed |
| `goldenflows-update-site`        | Keeps the site up to date with your branch, and marks which version a tag shipped                    | A merge, a tag, or started by hand                              |

**Which branch?** The one your pull requests are merged into. `init` takes the default branch of the repository, says so,
and keeps it in `goldenflows.json` as `"branches": ["dev"]`. For another one, `goldenflows init --tool
ccosnean/goldenflows --branch dev --force` changes both that and the workflows. The site shows one branch for now. A pull
request from that branch to another one, such as a release from `dev` to `main`, isn't compared: the site shows it already.
GitHub only offers to start a workflow by hand when it is on the default branch too.

**Dependabot** gets no normal secrets. For a report on its pull requests, add `GOLDENFLOWS_API_KEY` once more under
**Settings → Secrets and variables → Dependabot**.

Without GitHub, `GOLDENFLOWS_API_KEY=<key> goldenflows build --complete` sends a build there. [Reading a report](reading-a-report.md) is for whoever looks at one.

## Pictures that are already in git

If a project commits its flows, its history is there already:

```json
{
  "project": "corner-shop",
  "title": "Corner Shop",
  "live": ["production/*"],
  "committed": {
    "folder": "test/flows",
    "renderer": "macos/flutter",
    "variant": { "width": 393, "height": 852, "density": 2 }
  }
}
```

`goldenflows import-git` turns every commit that changed them into a version, without recording
anything again.
