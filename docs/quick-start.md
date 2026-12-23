# Quick start

From a Flutter project to its flows in a browser, on your own computer. Nothing is uploaded.

## 1. Get the command

Download `golden-flows` for your computer from the releases of this repo, and put it on your `PATH`. It
is one file and needs no Node. From a checkout of this repo, `pnpm install && pnpm binary` makes it at
`packages/cli/binary/golden-flows`.

## 2. Name the project

In its folder:

```bash
golden-flows init
```

It writes `golden-flows.json`, with the name people see and the command that records, and adds what is
recorded to `.gitignore`. Look through the file, and add
`"url": "https://github.com/<owner>/<repo>"` so pull requests are linked.

## 3. Record a journey

Add the SDK, configure it once and write the first flow, as in [its guide](../sdks/flutter/README.md).
Then record:

```bash
rm -rf .golden-flows
GOLDEN_FLOWS_OUT=$PWD/.golden-flows flutter test --tags flow
golden-flows validate     # says what is wrong with the recording, if anything is
```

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

[`deploy/firebase`](../deploy/firebase/README.md) hosts the flows for your colleagues, and
`golden-flows init --tool <owner>/<this repo>` writes the workflows that record and judge every pull
request. [Reading a report](reading-a-report.md) is for whoever looks at one.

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
