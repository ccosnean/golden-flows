# golden-flows-host

Puts [Golden Flows](https://goldenflows.web.app) on a Firebase project of your own: the recorded journeys of your
apps, for the people you let in. The pictures stay in your bucket, and nobody else runs anything.

You need Node 22.18 or newer, [gcloud](https://cloud.google.com/sdk/docs/install), and a Firebase project on the
Blaze plan.

```bash
mkdir my-flows && cd my-flows                 # set-up writes the settings of the site here
gcloud auth login
npx golden-flows-host login
npx golden-flows-host set-up my-firebase-project --owner you@example.com --allow '*@example.com'
npx golden-flows-host set-up my-firebase-project --owner you@example.com --allow '*@example.com' --yes
npx golden-flows-host deploy
```

The first `set-up` only says what is missing. The one with `--yes` makes it, and replaces nothing that is
there. Then open the address, choose **New project**, and follow its steps.

A new version of the site: `npx golden-flows-host@latest deploy`, in the same folder.

[The guide](https://github.com/ccosnean/golden-flows/blob/main/deploy/firebase/README.md) says how it works, what is
made in your project, and who gets in.
