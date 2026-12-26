# The format, version 2

Everything in Golden Flows meets here. SDKs write it, the CLI stores it, the viewer shows it.

## What an SDK writes

```text
<output>/
  bundle.json                               what is true for every flow: SDK, renderer, axes, variants
  <feature>/<flow>/flow.json                the default variant
  <feature>/<flow>/01_<step>.png            its pictures, PNG or WebP
  <feature>/<flow>/<variant>/flow.json      another variant, with its own pictures
```

A variant is one option of every axis, such as the tablet in dark. It is named after the options that
aren't the first of their axis (`tablet-dark`), or `default`. See
[decision 7](../docs/decisions/0007-variants-are-made-of-axes.md).

An SDK that writes this folder works with everything else. `flow.json` appears last, and only for a
flow that ran to its end.

## What a store holds

```text
objects/<sha256>.png|webp|json    pictures, flow documents, histories, search data: named by content
builds/<commit>/<sha256>.json     every build of the main line, by the commit it was recorded at
previews/<commit>/<sha256>.json   the same for pull requests
refs/main.json                    where the main line is
refs/pulls/<number>.json          each pull request: where it is and what it is compared with
refs/releases/<tag>.json          each release
refs/unstable.json                the flows that differ by themselves
index/<line>.json                 what the viewer loads first: main, or pull-<number>
index/pull-<number>-report.json   what a pull request changes, held against what it said it would
index/pulls.json                  the pull requests there are
```

Objects and builds never change. Refs do. The index is computed from builds and can always be made
again. It names the histories and the search data by their content, so replacing this one file is what
publishes a build: a reader sees all of it or nothing.

A site that several projects share also answers `index/projects.json` in each of them. Its server makes
that from their indexes, so no store has it.

The line of a pull request has two versions: the main build it is compared with, and its own newest
build. It is read like any other line.

| Schema                                                                                                              | Document                                  |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| [`flow`](schema/flow.schema.json)                                                                                   | One journey in one variant                |
| [`bundle`](schema/bundle.schema.json)                                                                               | One recording                             |
| [`build`](schema/build.schema.json)                                                                                 | Every flow of a project at one commit     |
| [`ref`](schema/ref.schema.json)                                                                                     | A name that points at a build             |
| [`index`](schema/index.schema.json), [`history`](schema/history.schema.json), [`search`](schema/search.schema.json) | What the viewer reads                     |
| [`pulls`](schema/pulls.schema.json)                                                                                 | The pull requests someone can look at     |
| [`projects`](schema/projects.schema.json)                                                                           | The projects of a shared site             |
| [`report`](schema/report.schema.json)                                                                               | What a pull request changes, judged       |
| [`unstable`](schema/unstable.schema.json)                                                                           | The flows that differ by themselves       |
| [`config`](schema/config.schema.json)                                                                               | A project's settings: `golden-flows.json` |

`pixels` in a stored flow is the SHA-256 of the picture as 8-bit RGBA, row by row from the top. Two
pictures with the same size and the same `pixels` look the same, whatever wrote the files.

## Versions

Every document says its version in `schema`. A reader refuses a version it doesn't know and says
whether to upgrade. A field that is added and can be ignored still raises the version, because
unknown fields are refused: a typo must not pass as data.

## Conformance samples

- `conformance/<schema>/valid`: documents every reader accepts.
- `conformance/<schema>/invalid`: documents every reader refuses, with the problems it names.
- `conformance/flow/old`: flows of older versions and what they become.
- `conformance/recording`: journeys an SDK runs, and the `flow.json` or the error it must end with.
