# goldenflows

The command line of [Golden Flows](https://goldenflows.web.app): what an app looks like, journey by journey, and
what changed. `npx goldenflows init` starts a project, and the
[quick start](https://github.com/ccosnean/goldenflows/blob/main/docs/quick-start.md) goes on from there.

It works on a project: a folder with a `goldenflows.json`.

```json
{ "project": "corner-shop", "title": "Corner Shop", "url": "https://github.com/<owner>/<repo>" }
```

- `url`: where the project lives. On GitHub, pull requests and commits are linked.
- `branches`: the branch the site shows, where your work is merged, such as `["dev"]`. One for now.
- `live`: which tags customers use, such as `["production/*"]`. Without it, say it with `--live`.
- `record`: the command that records every flow. `setup`: what a fresh copy needs before that.
- `screens`: the files that draw screens. `guarded`: the files that decide what is recorded.
- `site`: the project on a shared site. Reports link to it. **With a key in `GOLDENFLOWS_API_KEY`, builds are kept
  there**, and a publish checks that it asks for a login.
- `store`: where builds are kept without a key: a folder, or `gs://<bucket>/<project>` with a token in
  `GOLDENFLOWS_TOKEN` or gcloud. `--store` and `GOLDENFLOWS_STORE` go before all of this.

| Command                          | What it does                                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `serve`                          | Opens the flows on this computer. A new recording shows as a draft, without being stored |
| `init [--tool <repo>]`           | Sets up a project, with two workflows for GitHub. `--branch dev` names the branch        |
| `check --scope "<flows>: <why>"` | What your work changes, before you say it is done                                        |
| `stable [--times <n>]`           | Records the same code again and names the flows that differ                              |
| `instructions`                   | For agents: how to work with flows                                                       |
| `validate [folder]`              | Checks a recording and names everything that is wrong with it                            |
| `build [folder] --complete`      | Stores a recording as the build of a commit                                              |
| `build --pull <n> [folder]`      | Stores a recording as what pull request `n` would make of the product, next to that      |
| `report <n>`                     | What a pull request changes, held against what it said. `--json` as data                 |
| `describe <n>`                   | Judges it again after its description was edited                                         |
| `merged [commit]`                | What a merge changed that no pull request had shown                                      |
| `close <n>`                      | Marks a pull request that was given up                                                   |
| `release <tag> [--live]`         | Marks what a tag shipped                                                                 |
| `diff <from> [to]`               | What changed between two versions, as Markdown                                           |
| `diff --pull <n>`                | What a pull request changes, as Markdown                                                 |
| `import-git [--last <n>]`        | Makes builds from pictures that are committed to git                                     |
| `reindex`                        | Computes the index again                                                                 |

- `--complete` says that every flow was recorded. Only then does a missing flow count as removed.
- Builds may arrive late or twice. Their place comes from the commits.
- A pull request is compared with the build from where it left its branch, so what others merged since
  never looks like its work. It counts as merged once the branch has a build with its number.
- Exit codes: `0` all is well, `1` something was found (a change nobody announced, a wrong recording, a
  missing build), `2` it was called or set up wrong.
- `serve` listens on this computer only.

`test/` covers the commands; `e2e/` opens the viewer in a real browser, with accessibility checks.
