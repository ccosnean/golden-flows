# The shared site, on Firebase

`browser → Firebase Hosting → one function → a private bucket`

Whoever your rules let in sees every flow of every project in the bucket. Everybody else gets a page to sign
in, at any address, and nothing more. The only thing in a database is those rules, and nothing else has to run.

The tests run all of it on Firebase's emulators, on your own computer: `pnpm emulators` from the top of
the repo. It needs Java 25. **It hasn't been deployed to a real project yet**, so read the output of the
commands below the first time.

## Set it up once

1. In a Firebase project on the Blaze plan, turn on **Authentication** with **Google**, add a **web app**
   and a **Hosting site**.
2. Make the bucket, close to the people who use it, and closed to everybody else:

   ```bash
   gcloud storage buckets create gs://my-flows --project my-firebase-project --location europe-west1 \
     --uniform-bucket-level-access --public-access-prevention
   ```

3. Copy `site.example.json` to `site.json` and fill it in. Git ignores it. Nothing in it is a secret.
4. Let the function read the bucket and the rules, and make sessions. It runs as the default compute account:

   ```bash
   account="$(gcloud projects describe my-firebase-project --format 'value(projectNumber)')-compute@developer.gserviceaccount.com"
   gcloud storage buckets add-iam-policy-binding gs://my-flows \
     --member "serviceAccount:$account" --role roles/storage.objectViewer
   gcloud projects add-iam-policy-binding my-firebase-project \
     --member "serviceAccount:$account" --role roles/firebaseauth.admin
   gcloud projects add-iam-policy-binding my-firebase-project \
     --member "serviceAccount:$account" --role roles/datastore.viewer
   ```

5. Say who may sign in, as [below](#who-may-sign-in).
6. Deploy. Do it again when this repo has a new version; new flows need no deploy.

   ```bash
   pnpm build
   pnpm --filter @golden-flows/deploy-firebase prepare-site
   cd deploy/firebase/out && firebase deploy --project my-firebase-project --only hosting,functions
   ```

   Is the bucket one that Firebase knows? Then add `,storage`: its rules refuse everybody. Is Firestore used
   only for this? Then add `,firestore`, for the same reason.

7. Open the address without signing in, and again in a private window. Both have to ask for a login.

## Who may sign in

In the Firebase console, under **Firestore Database**, create the database `(default)` in production mode
and start a collection called `access`. Add a document for each rule. Its **document ID is the rule**, and it
needs no fields:

| Document ID       | Who gets in                                               |
| ----------------- | --------------------------------------------------------- |
| `*@example.com`   | Everyone at a company whose mail is with Google Workspace |
| `robin@gmail.com` | One person, with the Google account that has this address |

- A change works within a minute, without a deploy. Deleting a document also ends the sessions of those it
  let in.
- **Is the company's mail somewhere else than with Google?** Then a `*` lets nobody in, because nobody can
  say who has left. Name each person. They make a Google account with their work address.
- Without a rule nobody gets in. The function's log names documents that aren't rules.
- **Is Firestore also used by an app?** Then make sure its own rules let nobody read or write `access`:
  who can write there can let themselves in. A Firebase project only for this site is safer.

[Decision 14](../../docs/decisions/0014-who-may-sign-in.md) has the reasons.

## Let a project publish

Every project has a folder of its own in the bucket. GitHub proves who it is by itself, so there is no
key to keep. Two accounts, so that what judges a pull request can't touch the main line:

```bash
gcloud iam workload-identity-pools create github --location global
gcloud iam workload-identity-pools providers create-oidc github --location global \
  --workload-identity-pool github --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping "google.subject=assertion.sub,attribute.workflow=assertion.workflow_ref" \
  --attribute-condition "assertion.repository_id == '<id of the repository>' && assertion.workflow_ref.endsWith('@refs/heads/main')"
gcloud iam service-accounts create flows-publish
gcloud iam service-accounts create flows-preview
```

**The condition matters.** With it, only workflows as they are on the main branch get in. Without it, a
pull request could change a workflow and publish what it likes. `gh api repos/<owner>/<repo> --jq .id`
gives the id.

| Account         | Who may use it: `roles/iam.workloadIdentityUser`, by `attribute.workflow` | What it may do in the bucket                                                                                                                 |
| --------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `flows-publish` | `flows-main.yml`, `flows-release.yml`, `flows-stable.yml`                 | `roles/storage.objectUser`                                                                                                                   |
| `flows-preview` | `flows-judge.yml`                                                         | `roles/storage.objectViewer`, and `objectUser` except for `builds/`, `refs/main.json`, `refs/releases/` and `index/main.json` of the project |

Then, in the project's repository:

1. `golden-flows init --tool ccosnean/golden-flows` writes the workflows. Commit them.
2. Set these variables. None of them is a secret:

   | Variable                  | For example                                                                        |
   | ------------------------- | ---------------------------------------------------------------------------------- |
   | `FLOWS_STORE`             | `gs://my-flows/corner-shop`                                                        |
   | `FLOWS_IDENTITY_PROVIDER` | `projects/<number>/locations/global/workloadIdentityPools/github/providers/github` |
   | `FLOWS_PUBLISH_ACCOUNT`   | `flows-publish@my-firebase-project.iam.gserviceaccount.com`                        |
   | `FLOWS_PREVIEW_ACCOUNT`   | `flows-preview@my-firebase-project.iam.gserviceaccount.com`                        |

3. Put the project's address in its `golden-flows.json`: `"site": "https://my-flows.web.app/corner-shop/"`.
   Reports link to it, and every publish checks that it asks for a login.
4. Start `flows-main` once by hand. It records the first version, which pull requests are compared with.

## What is where

- `scripts/site.ts`: makes `out/` from `site.json`, with the function built in `apps/gateway`.
- `apps/gateway/src/app.ts`: every rule about who gets what. It knows nothing of Firebase.
- `apps/gateway/src/rules.ts`: what a rule is.
- `e2e/`: a visitor, a stranger, a guest and a colleague on the running site.
