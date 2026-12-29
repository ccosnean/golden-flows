# Golden Flows, for agents

The journeys of this app are recorded as pictures: every screen, with what the user taps to get to the
next one. People use them to see what you changed, and what the app does today. They look at your
report before they look at your code.

## 1. Before you change anything, say which flows may change

Take it from the task, not from what you see later. `goldenflows.json` is in the project's folder, and
the flows are in the tests that end in `_flow_test`. A flow is called `<feature>/<flow>`. Read the tests
first to find out which flows get to the screen you will change.

| The task                          | The scope                                       |
| --------------------------------- | ----------------------------------------------- |
| "Show delivery costs in the cart" | `checkout/*: The cart says what delivery costs` |
| "Tidy up the price formatting"    | `none`                                          |
| "Upgrade the framework"           | `*: The new version draws text differently`     |

As narrow as the task allows: `checkout/*` when every checkout flow shows what the task is about, their
own names when only some do. One line for each pattern, each with a reason a colleague
understands. It is about flows that are there already. One you add is listed as new by itself.

**The scope is only compared with names.** Every flow whose pictures changed and whose name fits is called expected,
whatever it looks like now. So a wide pattern hides what you broke. Look at what a pattern matches before you use it:
`checkout/pay*` is about `checkout/payment_declined` too. Do the names not let you say what you mean, because
everything is in one folder or is called `test_1`? Name the flows one by one, and mention it in your answer.

**Is it a bug report?** Write the flow that shows the bug first, and look at its pictures before you
change the app. If the app already does what was asked, say so, with what you found instead.

## 2. Add the flow when there is something new to see

A new screen, or a new state of one: empty, failed, refused, loading, several instead of one, behind a
flag. The report can't tell you that one is missing when other flows changed. Copy the nearest flow and
change it.

- **The name decides what later scopes can say, so take care with it.** The folder is a part of the product, in the
  words of the people who use it: `checkout`, not `widgets`, `misc` or a ticket. Use one that is there when the flow
  belongs in it. `<folder>/*` should be true for every flow inside.
- The name says what happens, and how it ends when that isn't the usual way: `payment_declined`, not `test_2`,
  `payment_screen` or `tap_pay`. Flows that belong together start the same: `sign_in`, `sign_in_wrong_code`.
- One action leads from a screen to the next: record a step after each.
- Name a step after what the user sees (`code_refused`), not after what was tapped.
- Only made-up data, and never a real server. Time, random values and pictures from the network come
  from the test, or the flow differs from itself every time.
- When the shared test data can't do what the flow needs, add an option to it, and leave what the other
  flows use as it is.
- Is there a time on the screen now? Let the app take its clock from outside, with the real one as the
  default, and give it one that stands still in the shared test data. The same goes for random values.
- Say what it is based on (an account, a flag, missing data) the way the other flows do.

**Is it a refactoring?** A state without a flow can break without anybody seeing it. Write the missing
flow first, commit it, and compare your work with that commit: `check --since <commit>`.

## 3. Check your work before you say it is done

```bash
goldenflows check --scope "checkout/*: The cart says what delivery costs" --sheet /tmp/flows
```

Repeat `--scope` for more patterns, or write `--scope none`. It records your work, committed or not, and
the version you started from, both on this computer, and compares them. With `--only "checkout/*"` it is
quicker while you work, but the last run is without it.
Then **open the pictures** in the folder of `--sheet`: before on top, after below, and a red frame
around each part that differs, on the default screen and on the narrowest one. That is how you find text
that is cut off, and what you didn't think of. Flows with the same change are drawn once. For new colors,
look at a dark variant too: `--variant <name>`.

What each part of the report asks of you:

- **Not expected**: you changed something the task didn't ask for. Usually a shared widget, style or
  text. Undo that part, or make the change only where it belongs. If the task can't be done without it,
  see 4.
- **Checked less than before**: a flow, a step or a known issue is gone, or something is covered. Put it
  back, unless the task is about exactly that.
- **A file decides what is recorded, and was edited**: is it the shared test data, and did a flow need
  it? Then keep it, and say in the description what you added and why. Otherwise put it back.
- **A flow failed**: the journey doesn't work anymore, or works differently. Fix the app, or the flow
  if the task changes the journey.
- **Said to change, but no screen shows it**: your change doesn't do what you think, or no flow goes
  there. Then write that flow.
- **Screen code changed, and no flow shows a difference**: fine for a refactoring. Otherwise a flow is
  missing.
- **Unstable**: it differs without a change. Give it fixed data.

It ends with 0 when nothing is left to explain. After an edit of the shared test data it always ends
with 1: a person should look at that file. Say so, and don't try to get rid of it.

## 4. When more has to change than you said

Say so. Add the pattern with its reason, keep the ones that were there, and mention it in your answer.
The report shows that the scope was widened. That is fine when there is a reason, and nobody can tell
whether there is one unless you write it.

Did you find something that was broken before? Leave it as it is, and mention it.

## 5. In the description of the pull request

    ```flows
    checkout/*: The cart says what delivery costs
    ```

or `none` in the place of the patterns. Above it, name the flows that changed and the ones you added. The
report is written below it by itself: leave the part between the `goldenflows` comments alone.

## Never

- Delete, skip or shorten a flow, or cover a part of a screen, to make a report quieter.
- Change what other flows are recorded from, `goldenflows.json`, the recorder's setup or a workflow,
  unless that is the task.
- Use `*` or a whole feature because it is easier than finding out what changed.
- Rename or move a flow so that it fits the scope. A name that is wrong is changed in work of its own, with
  `renamedFrom`, or the flow loses its history.
- Say it is checked when `check` didn't run to its end. Say what went wrong instead.

In your last answer, name the same flows, whether `check` ran to its end, and what it still says.
