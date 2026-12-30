# Add Golden Flows to a Flutter app

You are an agent, and someone asked you to add Golden Flows to their app. It records journeys through the app as
pictures inside `flutter test`: the real screens, tapped through with made-up data. This guide takes you from nothing
to three to five recorded flows. All of it happens on this computer, and nothing is uploaded.

Is there a `goldenflows.json` already? Then the app has it: run `npx goldenflows instructions` and follow those.

## 1. Look before you change anything

- It needs Flutter 3.35 or newer (`flutter --version`), macOS or Linux, a git repository, and Node 22.18 or newer. Is
  Node missing? The quick start has the command as one file: **REPO**/blob/main/docs/quick-start.md
- Does the project have a `.fvmrc`? Then write `fvm flutter` wherever this guide says `flutter`, and in `record` and
  `setup` of `goldenflows.json`.
- Find out how the app starts: what `main()` sets up, where it gets its data, how it knows who is signed in. Look for
  fakes and widget tests that are there already, and use those.
- Choose three to five journeys that matter most, such as signing in, the main thing people do, and one that goes
  wrong.
- Name them before you write them, as `<part of the product>/<what happens>`: `account/sign_in`, `checkout/pay`,
  `checkout/payment_declined`. **These names matter more than they seem to.** Later, whoever changes the app says what
  is meant to change by name, such as `checkout/*`, and every other flow that changed is reported. With `app/test_1`
  nobody can say anything but "everything", and nothing is ever reported. So:
  - the folder is a part of the product, in the words of the people who use it. Not `widgets`, `misc`, a team or a
    ticket;
  - the name is what happens, not a screen or a button;
  - flows that belong together start the same: `sign_in`, `sign_in_wrong_code`.
- Tell the person which flows you chose and what they are called, and go on.
  The reasons, with an example: **REPO**/blob/main/docs/naming-flows.md

## 2. Set it up

In the folder with `pubspec.yaml`:

```bash
npx goldenflows init
flutter pub add dev:goldenflows
```

`init` writes `goldenflows.json` and adds what is recorded to `.gitignore`. Read the file. Is `lib/*` too much for
`screens`? Name the folders that draw screens.

## 3. Write the first flow

The smallest one first, to see that it works. In `test/flows/<feature>/<flow>_flow_test.dart`:

```dart
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenflows/goldenflows.dart';
import 'package:my_app/main.dart';

void main() {
  flowTest('open_settings', title: 'Open the settings', kind: FlowKind.happy, (tester, flow) async {
    await flow.start(const MyApp(), entry: 'Open the app');
    await flow.step('home');
    await flow.tap(find.text('Settings'), 'Settings');
    await flow.step('settings');
  });
}
```

- The folder is the part of the product, and the first argument is the name: this one is `settings/open_settings` in
  `test/flows/settings/`. Use the names you chose in step 1.
- One action leads from a screen to the next, and every screen gets a `flow.step`. Name it after what the user sees.
- `flow.enterText(finder, 'text', into: 'Email')` types.

**An app rarely starts like this.** It wants a server, a sign-in, plugins or the time. Give it fakes, at the edge of
the app: the client, the repository or the provider that it gets from outside. Put them in `test/support/`, so all flows
share them. Never a real server, a real account or real people's data. When the app takes something from nowhere, such
as `DateTime.now()`, let it come from outside, with the real one as the default. Keep such changes in `lib/` small, and
name each one in your answer.

The guide of the SDK has sizes, dark mode, languages, fonts and what to do with a screen that never stops moving:
**REPO**/blob/main/sdks/flutter/README.md

## 4. Record it, and look

```bash
rm -rf .goldenflows/recording
GOLDENFLOWS_OUT=$PWD/.goldenflows/recording flutter test --tags flow
npx goldenflows validate
```

**Open the pictures** in `.goldenflows/recording`. Is every screen what a user would see, with its fonts, icons and pictures, and
without an error or a spinner that never ends? Fix the test or the fakes until it is. A picture nobody looked at proves
nothing.

Then write the other flows, and do the same for each.

## 5. Make sure they are the same every time

```bash
npx goldenflows stable
```

It records twice and names every flow that differs from itself. Give those fixed data: a time that stands still, no
random values, no pictures from the network.

## 6. Tell the next agent

Add this to `AGENTS.md` or `CLAUDE.md`, whichever the project has:

```
Before you change the app, run `npx goldenflows instructions` and follow them.
```

## 7. Say what you did

Run the project's own tests and `flutter analyze` first. Then tell the person:

- which flows there are, and that `npx goldenflows serve` opens them;
- what you faked, and each change in `lib/`;
- what you couldn't record, and why.

Then offer the next steps, and **don't do them without a yes**, because they need an account, a secret or money:

- **Every pull request that changes a flow gets a report:** `npx goldenflows init --tool ccosnean/goldenflows` writes two workflows for
  GitHub: one checks pull requests, the other updates the site after a merge. They need a site to publish to. Ask which
  branch work is merged into, and name it with `--branch dev` when it isn't the default one.
- **A site for the team**, on their own Firebase project: **REPO**/blob/main/deploy/firebase/README.md

## Never

- Commit the pictures or `.goldenflows/recording`, unless the person wants that.
- Put a password, a key or the data of a real person in a test.
- Delete or loosen a test that was there to make this work.
- Say that it works when the recording failed or you didn't look at the pictures. Say what went wrong.
