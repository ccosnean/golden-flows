# Quick start

From a Flutter project to its flows in a browser, on your own computer. Nothing is uploaded.

You need Flutter 3.35 or newer, on macOS or Linux, and a project in git. Windows isn't tested yet; WSL is
Linux.

## 1. Get the command

```bash
platform=macos-arm64     # or linux-x64, linux-arm64
mkdir -p ~/.local/bin
curl -fsSL https://github.com/ccosnean/golden-flows/releases/latest/download/golden-flows-$platform.tar.gz |
  tar -xz -C ~/.local/bin
golden-flows --version
```

Not found? Then `~/.local/bin` isn't on your `PATH`: add `export PATH="$HOME/.local/bin:$PATH"` to
`~/.zshrc` or `~/.bashrc`. The command is one file and needs no Node.

On a Mac with an Intel processor there is no such file yet. With Node 24, make the command from the source:

```bash
git clone --branch v0.1.0 https://github.com/ccosnean/golden-flows.git ~/golden-flows
cd ~/golden-flows && corepack enable && pnpm install && pnpm --filter "@golden-flows/cli..." build
mkdir -p ~/.local/bin && ln -s ~/golden-flows/packages/cli/bin/golden-flows.js ~/.local/bin/golden-flows
```

## 2. Name the project

In the folder with your `pubspec.yaml`:

```bash
golden-flows init
```

It writes `golden-flows.json`, with the name people see and the command that records, and adds what is
recorded to `.gitignore`. Look through the file, and add
`"url": "https://github.com/<owner>/<repo>"` so pull requests are linked.

## 3. Record a journey

Add the SDK:

```bash
flutter pub add 'dev:golden_flows:{"git":{"url":"https://github.com/ccosnean/golden-flows.git","path":"sdks/flutter","ref":"v0.1.0"}}'
```

Write a first flow, in `test/flows/home/open_flow_test.dart`. Put your own package and widget in it:

```dart
import 'package:golden_flows/golden_flows.dart';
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
rm -rf .golden-flows
GOLDEN_FLOWS_OUT=$PWD/.golden-flows flutter test --tags flow
golden-flows validate     # says what is wrong with the recording, if anything is
```

With FVM, write `fvm flutter` here and in `record` and `setup` of `golden-flows.json`.

An app that talks to a server, or needs a sign-in, has to be given made-up data: see
[the guide of the SDK](../sdks/flutter/README.md). It also has screens, themes and languages.

## 4. Look at it

```bash
golden-flows serve
```

The recording shows as a draft. Record again and reload: what is different from the stored builds is
marked. Press `?` for the keys.

## 5. Keep it

```bash
golden-flows build --complete              # the flows of this commit, on the main line
golden-flows build --complete --pull 21    # or what pull request 21 would make of the product
golden-flows diff --pull 21                # what it changes, as Markdown
```

`--complete` says that all flows were recorded. Only then does a missing one count as removed.

## 6. Check work before it is done

```bash
golden-flows check --scope "checkout/*: The cart says what delivery costs" --sheet /tmp/flows
```

It compares your work with where it left the main branch, and says what changed that you didn't name.
Agents do the same: put "Before you change the app, run `golden-flows instructions` and
follow them" in `AGENTS.md` or `CLAUDE.md`.

## 7. Share it

[`deploy/firebase`](../deploy/firebase/README.md) hosts the flows for your colleagues. Is there such a site
already? Then ask an owner of it for a project and two keys, and:

1. Add its address to `golden-flows.json`: `"site": "https://my-flows.web.app/corner-shop/"`.
2. Keep the keys as secrets of the repository: `GOLDEN_FLOWS_API_KEY`, and `GOLDEN_FLOWS_PREVIEW_API_KEY` for the one that is
   only for previews.
3. `golden-flows init --tool ccosnean/golden-flows` writes the workflows that record and judge every pull
   request. Commit them, and start `flows-main` once by hand.

Without GitHub, `GOLDEN_FLOWS_API_KEY=<key> golden-flows build --complete` sends a build there. [Reading a report](reading-a-report.md) is for whoever looks at one.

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

`golden-flows import-git` turns every commit that changed them into a version, without recording
anything again.
