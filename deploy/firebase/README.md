# The shared site, on Firebase

`browser → Firebase Hosting → one function → a private bucket`

Whoever your rules let in sees the flows, of every project or only of some. Everybody else gets a page to sign
in, at any address, and nothing more. A small database has those rules and the keys, and nothing else has to run.

The tests run all of it on Firebase's emulators, on your own computer: `pnpm emulators` from the top of
the repo. It needs Java 25.

## How it works

1. Someone opens a link. Without a session, the function answers any address with the page to sign in.
2. They sign in with Google. The page sends two tokens to `/_auth/session`: Firebase's, which says who it is,
   and Google's, which says whether a company manages the account.
3. The function checks both, looks for a [rule](#who-may-sign-in) that lets them in, and answers with a
   session: a cookie that no script can read. The page loads again, at the link they opened.
4. They stay signed in in that browser until they sign out, or don't come back for 400 days.
5. On every request after that it checks the session and the rules again. Then it hands out one of these:

   | Address                 | What it is                                           |
   | ----------------------- | ---------------------------------------------------- |
   | `/`                     | The projects, or the only one there is               |
   | `/corner-shop/`         | The viewer. It is the same for every project         |
   | `/corner-shop/data/…`   | A file from the folder of that project in the bucket |
   | `/corner-shop/settings` | Who may see it, and its keys. Only for owners        |

New flows come in through [its API](#the-api), from [a project's own workflows](#let-a-project-publish), so they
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
     --support-email you@example.com --owner you@example.com --allow '*@example.com'
   ```

   `--support-email` is shown by Google to whoever signs in, and has to be your own address or that of a group
   you manage. `--owner` is [who changes settings](#owners), and `--allow` is [who may sign in](#who-may-sign-in). Without arguments it lists the other options,
   such as `--region`: **the database can't move to another region later.**

4. Run it again with `--yes`. It makes what is missing, and nothing that is there is replaced. If it stops, it
   says where: run it again to go on.
5. Deploy. Do it again when this repo has a new version; new flows need no deploy.

   ```bash
   pnpm build
   pnpm --filter @golden-flows/deploy-firebase prepare-site
   cd deploy/firebase/out
   pnpm --filter @golden-flows/deploy-firebase exec firebase deploy --config "$PWD/firebase.json" \
     --project my-firebase-project --only hosting,functions,firestore,storage
   ```

   **The first time, it ends with an error about a cleanup policy.** The function is there by then, but the
   site isn't. Say how long old builds of the function are kept, and deploy again:

   ```bash
   pnpm --filter @golden-flows/deploy-firebase exec firebase functions:artifacts:setpolicy \
     --location europe-west1 --days 3 --project my-firebase-project
   ```

   Leave out `firestore` when an app uses the same database: this would replace its rules.

6. Open the address without signing in, and again in a private window. Both have to ask for a login. Then sign
   in, once with an account that a `*` lets in and once with one that has a rule of its own.

### What the script makes

| What                         | Why                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Services of Google Cloud     | Firebase, Compute, Firestore, Identity Toolkit and Storage                                                     |
| A web app and a Hosting site | The sign-in page, and the address                                                                              |
| A private bucket             | The flows, under Storage in the Firebase console. Only the site reads it                                       |
| A Firestore database         | Who may sign in, who is, and the keys                                                                          |
| Three roles for the function | It reads and writes the bucket and the database, and looks up accounts. It runs as the default compute account |
| Sign-in with Google          | Switched on, and allowed at the address of the site                                                            |
| `site.json`                  | The settings. Git ignores it, and nothing in it is a secret                                                    |

To do it by hand, make the same in the Firebase console, start the collection `owners` in the database, and copy
`site.example.json` to `site.json`. A bucket that you made in Google Cloud is imported on the page Storage.

## Who may sign in

An owner sets this on the settings page of a project, for that project or for all of them. Each line is a rule:

| Rule              | Who gets in                                               |
| ----------------- | --------------------------------------------------------- |
| `*@example.com`   | Everyone at a company whose mail is with Google Workspace |
| `robin@gmail.com` | One person, with the Google account that has this address |

- A change works within a minute, without a deploy. Removing a rule also ends the sessions of those it let
  in.
- **Is the company's mail somewhere else than with Google?** Then a `*` lets nobody in, because nobody can
  say who has left. Name each person. They make a Google account with their work address.
- Without a rule nobody gets in. The function's log names documents that aren't rules.
- **Is Firestore also used by an app?** Then make sure its own rules let nobody read or write `access`, `owners`,
  `keys`, `people`, `projects` and `sessions`: who can write there can let themselves in. A Firebase project only for this site is safer.

- **Did someone leave whom a rule with a `*` let in?** Closing their Google account keeps them from signing in
  again, but Google doesn't tell the site, so where they are signed in they stay. End that in the Firebase
  console: Authentication > Users > Disable account. They are out within a minute, everywhere.
- Pictures that a browser has loaded stay in it, also after someone is taken off.

- The rules are in Firestore, in the collection `access`. The **document ID is the rule**. Without fields it is
  about every project, and with `projects`, a list, about those.

### Owners

An owner sees every project, adds projects, changes who may see them, and makes keys. `set-up … --owner
<address> --yes` adds one. So does a document in the collection `owners`, in the Firebase console, with the
address as its ID and no fields. Deleting it takes that away. The site itself can't change owners yet.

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

1. Open the site as an [owner](#owners) and choose **New project**. Its address, such as `/corner-shop/`, can't be
   changed later.
2. It opens with the steps for this project, ready to copy. They are:
   - **Generate a key.** It is shown once. Keep it as the secret `GOLDEN_FLOWS_API_KEY` of the repository: on
     GitHub under **Settings → Secrets and variables → Actions**, or with `gh secret set GOLDEN_FLOWS_API_KEY`.
   - Put the address of the project in `golden-flows.json`:
     `"site": "https://my-flows.web.app/corner-shop/"`.
   - `golden-flows init --tool ccosnean/golden-flows` writes the workflows. Commit them.
   - Start `flows-main` once by hand. It records the first version, which pull requests are compared with.

**Somewhere else than GitHub**, or from your own computer, the command does the same. With a key it sends the build
to the site, and without one it keeps it in a folder:

```bash
GOLDEN_FLOWS_API_KEY=gfk_… golden-flows build --complete
```

### When a key isn't accepted

The command and the workflow show what the site says:

| What it says                              | What to do                                                            |
| ----------------------------------------- | --------------------------------------------------------------------- |
| "GOLDEN_FLOWS_API_KEY is empty."          | The repository has no secret with that name                           |
| "This key isn't valid."                   | It was copied in part, is of another site, or its project was deleted |
| "The key … was retracted on …"            | Someone ended it. Generate a new one                                  |
| "The key … is for corner-shop, not for …" | `site` in `golden-flows.json` is the address of another project       |

### Keep keys safe

- **Did one leak?** Retract it on the settings page. It stops working at once and can't come back. Then
  generate another.
- **Whoever may push a branch to the repository can get its keys**, because GitHub gives secrets to every
  workflow there. With a key they can change the flows of that project, and nothing else. Pull requests from
  forks get none.
- The workflows only give a key to the steps that publish, never to those that run the code of the app.

[Decision 15](../../docs/decisions/0015-programs-publish-with-a-key.md) has the reasons.

### Delete a project

An owner can, under **Delete project** in its settings. It says what is in the project, warns when something still
publishes to it, and asks for the address of the project before it does anything. Then it is gone for good:

- every file in its folder of the bucket. `set-up` turns off the copies that Google keeps of deleted files for a
  week. Without that step they are still there for so long;
- its keys, its name, and the rules that are only about it. A rule about every project stays.

What stays: the database can still say for an hour what was in it, and pictures that a browser has loaded
stay in that browser. The repository keeps its workflows, which fail from then on, so remove them too.

### The API

The command does this for you. For other programs: files are at `/_api/v1/<project>/files/<path>`, with the header
`Authorization: Bearer <key>`.

| Request               | Answer                                                                         |
| --------------------- | ------------------------------------------------------------------------------ |
| `GET …/files?prefix=` | `{ "files": […] }`                                                             |
| `GET …/files/<path>`  | The file. With `?about`, `{ "version": "…" }`, which is `0` when there is none |
| `PUT …/files/<path>`  | `204`. With `?version=…`, only if the file still is that version: else `412`   |

Problems are `{ "error": "…" }`: `400` for what isn't right in the file, `401` for the key, `403` for another
project, `404`, and `413` for more than 20 MB.

## What is where

- `scripts/steps.ts`: every step of `set-up`, and how it knows that one is done.
- `scripts/site.ts`: makes `out/` from `site.json`, with the function built in `apps/gateway`.
- `apps/gateway/src/app.ts`: every rule about who gets what. It knows nothing of Firebase.
- `apps/gateway/src/access.ts`: who may see which project. `keys.ts`: what a key is. `api.ts`: what may come in.
- `e2e/`: a visitor, a stranger, a guest and a colleague on the running site.
