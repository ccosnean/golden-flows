# 16. Two workflows, and the branch has a name

**Decision:** a project gets two workflows. `goldenflows-check-pull-request` takes screenshots in one job and compares
them in another. `goldenflows-update-site` does what comes after a merge or a tag. The branch they follow is a setting.

**Why:** there were six, and nobody could tell from the list what each was for. Recording and judging were apart so that
a pull request couldn't change its own judge or reach the key. But whoever can push a branch can add a workflow that reads
the key, so that kept little safe. Two jobs keep what matters: the code of the app never runs where the key is.

**What follows:**

- A pull request can change how its own report is made. That is an edit of a workflow, among its changed files.
- Dependabot needs the key among its own secrets.
- Both workflows have the steps that take screenshots. A third file would be one more in the list, and an action in the
  repository would be missing in work that started before it.
- No recording at night to find flows that differ from themselves. The SDK pumps the frames, and an
  app gives its flows a fixed clock and fixed data, so the same code gives the same pictures. `goldenflows stable`
  checks that when someone doubts it.
- The site shows one branch. The setting is a list, so that more can come without a new one.
