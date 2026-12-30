# Releasing

**A merge into `main` does it**, once its checks have passed:

| What                    | When                                     | Where it goes                                                           |
| ----------------------- | ---------------------------------------- | ----------------------------------------------------------------------- |
| The public page         | After every merge                        | [goldenflows.web.app](https://goldenflows.web.app)                      |
| The packages, a release | After a merge with a version that is new | npm, pub.dev, and GitHub with the command as one file for each platform |

So a new version is one pull request:

1. `node scripts/version.ts 0.5.0`, and say what is new in `CHANGELOG.md` and `sdks/flutter/CHANGELOG.md`.
2. `pnpm check`, and merge it. **A version on npm or pub.dev can't be taken back.**

The workflow `deploy` puts the page there and makes the tag, and `release` does the rest. Did a part fail? Run only the
failed jobs of it again.

## The shop of the demo

The demo links to the commits of [its shop](../examples/flutter_demo/README.md) on GitHub. After a change of the shop
the page isn't deployed until the shop is there again, and the workflow says so. That writes the history of a public
repository anew, so a person does it.

The shared sites that people host themselves aren't deployed from here.

## What had to be set up once

No key or token is kept on GitHub. Each of the three trusts this repository:

- **npm:** the settings of the package, **Trusted Publisher**, GitHub Actions: `ccosnean`, `goldenflows`, `release.yml`,
  and allow it to publish directly.
- **pub.dev:** the page **Admin** of the package, **Automated publishing**: `ccosnean/goldenflows`, the tag pattern
  `v{{version}}`, and both events, push and `workflow_dispatch`.
- **Firebase:** an account that may only deploy Hosting, which only a workflow on `main` of this repository can use:

  ```bash
  sh scripts/connect-firebase.sh
  ```
