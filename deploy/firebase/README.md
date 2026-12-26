# The shared site, on Firebase

`browser → Firebase Hosting → one function → a private bucket`

Whoever your rules let in sees every flow of every project in the bucket. Everybody else gets a page to sign
in, at any address, and nothing more. The only thing in a database is those rules, and nothing else has to run.

The tests run all of it on Firebase's emulators, on your own computer: `pnpm emulators` from the top of
the repo. It needs Java 25.

## How it works

1. Someone opens a link. Without a session, the function answers any address with the page to sign in.
2. They sign in with Google. The page sends two tokens to `/_auth/session`: Firebase's, which says who it is,
   and Google's, which says whether a company manages the account.
3. The function checks both, looks for a [rule](#who-may-sign-in) that lets them in, and answers with a
   session: a cookie for 12 hours that no script can read. The page loads again, at the link they opened.
4. On every request after that it checks the session and the rules again. Then it hands out one of these:

   | Address               | What it is                                           |
   | --------------------- | ---------------------------------------------------- |
   | `/`                   | The projects, or the only one there is               |
   | `/corner-shop/`       | The viewer. It is the same for every project         |
   | `/corner-shop/data/…` | A file from the folder of that project in the bucket |

It only reads. New flows get into the bucket from [a project's own workflows](#let-a-project-publish), so they
need no deploy. On your own computer, `golden-flows serve` shows flows without any of this.

## Set it up once

You need [gcloud](https://cloud.google.com/sdk/docs/install), Node 24 and this repo with `pnpm install` done.

1. Make a project in the [Firebase console](https://console.firebase.google.com) and put it on the **Blaze**
   plan. That is the one thing no script does here, because it can cost money. A project only for this site
   is safest.
2. Sign in on your computer, as an owner of that project:

   ```bash
   gcloud auth login
   pnpm --filter @golden-flows/deploy-firebase exec firebase login
   ```

   Does it say later that you aren't signed in, though you are? Then something on your computer keeps the
   logins of `firebase` in a folder of its own. Name that folder in `XDG_CONFIG_HOME` for these commands. A
   company may also end both logins after some hours: sign in again and go on.

3. See what is missing. This changes nothing:

   ```bash
   pnpm --filter @golden-flows/deploy-firebase set-up my-firebase-project \
     --support-email you@example.com --allow '*@example.com' --allow robin@gmail.com
   ```

   `--support-email` is shown by Google to whoever signs in, and has to be your own address or that of a group
   you manage. `--allow` is [who may sign in](#who-may-sign-in). Without arguments it lists the other options,
   such as `--region`: **the database can't move to another region later.**

4. Run it again with `--yes`. It makes what is missing, and nothing that is there is replaced. If it stops, it
   says where: run it again to go on.
5. Deploy. Do it again when this repo has a new version; new flows need no deploy.

   ```bash
   pnpm build
   pnpm --filter @golden-flows/deploy-firebase prepare-site
   cd deploy/firebase/out
   pnpm --filter @golden-flows/deploy-firebase exec firebase deploy --config "$PWD/firebase.json" \
     --project my-firebase-project --only hosting,functions,firestore
   ```

   **The first time, it ends with an error about a cleanup policy.** The function is there by then, but the
   site isn't. Say how long old builds of the function are kept, and deploy again:

   ```bash
   pnpm --filter @golden-flows/deploy-firebase exec firebase functions:artifacts:setpolicy \
     --location europe-west1 --days 3 --project my-firebase-project
   ```

   Leave out `,firestore` when an app uses the same database: this would replace its rules.

6. Open the address without signing in, and again in a private window. Both have to ask for a login. Then sign
   in, once with an account that a `*` lets in and once with one that has a rule of its own.

### What the script makes

| What                         | Why                                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Services of Google Cloud     | Firebase, Compute, Firestore, Identity Toolkit and Storage                                    |
| A web app and a Hosting site | The sign-in page, and the address                                                             |
| A private bucket             | The flows. Nobody can make it public by accident                                              |
| A Firestore database         | The rules of who may sign in                                                                  |
| Three roles for the function | It reads the bucket and the rules, and makes sessions. It runs as the default compute account |
| Sign-in with Google          | Switched on, and allowed at the address of the site                                           |
| `site.json`                  | The settings. Git ignores it, and nothing in it is a secret                                   |

To do it by hand, make the same in the console, start the collection `access` in the database, and copy
`site.example.json` to `site.json`.

## Who may sign in

In the Firebase console, under **Firestore Database**, the collection `access` has a document for each rule.
Its **document ID is the rule**, and it needs no fields. `set-up … --allow <rule> --yes` adds one too.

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

- A company that closes someone's Google account keeps them from signing in again. A session they have already
  ends after 12 hours at most.
- Pictures that a browser has loaded stay in it, also after someone is taken off.

[Decision 14](../../docs/decisions/0014-who-may-sign-in.md) has the reasons.

### When someone can't get in

| What they see                                     | What to do                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| "This account may not see the flows."             | No rule has their address. Add one, or let them choose another account             |
| "No Google Workspace manages this account, …"     | Only a rule with a `*` has it. Add a rule with their whole address                 |
| "The site has a problem. Its log says which."     | Often the rules can't be read: is there a database, and has the function its role? |
| The page to sign in again, though they were in    | Their rule is gone, or the 12 hours are over                                       |
| A Google page that says the address isn't allowed | Run `set-up` again: it allows sign-in at the address of the site                   |

`firebase functions:log --project my-firebase-project` shows the log.

## Let a project publish

Every project has a folder of its own in the bucket, and a card on the first page of the site. Don't call
the folder `counter`, `analytics`, `ads` or the like: the folder is part of the address, and blockers of ads
and trackers stop such addresses. GitHub proves who it is by itself, so there is no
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

- `scripts/steps.ts`: every step of `set-up`, and how it knows that one is done.
- `scripts/site.ts`: makes `out/` from `site.json`, with the function built in `apps/gateway`.
- `apps/gateway/src/app.ts`: every rule about who gets what. It knows nothing of Firebase.
- `apps/gateway/src/rules.ts`: what a rule is.
- `e2e/`: a visitor, a stranger, a guest and a colleague on the running site.
