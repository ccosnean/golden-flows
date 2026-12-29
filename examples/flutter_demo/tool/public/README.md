# Corner Shop

A small shop with made-up data and made-up people. It is the demo of
[Golden Flows](https://github.com/ccosnean/goldenflows), which records what an app looks like, journey by journey, and
shows what changed.

- **[Look at its flows](https://goldenflows.web.app/demo/)**, without signing in.
- **[Open pull requests](https://github.com/ccosnean/corner-shop/pulls)**: each has a report in its description, with
  links to what changed.
- `test/flows/`: the tests that make the pictures.

```bash
flutter test --tags flow       # runs the flows
npx goldenflows check          # records them before and after your change, and compares
```

## In your own app

Nothing records this shop on GitHub: its flows and reports are made together with the demo. Your app gets two workflows
for that, with `npx goldenflows init --tool ccosnean/goldenflows`:

| Workflow                         | What it does                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------- |
| `goldenflows-check-pull-request` | Takes screenshots, compares them, and writes the report into the pull request |
| `goldenflows-update-site`        | Puts what was merged on the site, and marks releases                          |

The [quick start](https://github.com/ccosnean/goldenflows/blob/main/docs/quick-start.md) has all of it.

This shop is made from [the demo in the main repository](https://github.com/ccosnean/goldenflows/tree/main/examples/flutter_demo).
Its history is written anew when the demo changes, so please send changes there.
