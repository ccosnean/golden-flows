# Reading a report

Every pull request that changes a flow gets one, in its description. An agent gets the same one from
`goldenflows check` before it opens the pull request. It says what the app looks like now that it
didn't before, held against what the author said would change.

How it knows, step by step: [expected or not, and why names matter](naming-flows.md).

**Nothing changed? Then nothing is written.** A pull request without a different flow gets no report and no link,
and isn't in the list on the site. The check `flows` still says that it was compared. There is a report when a screen
isn't checked anymore or a flow failed, because nobody would notice that otherwise. A file that was edited without
an effect, or a flow that is known to be unstable, is no reason for one. When a later push takes every change back,
the report goes away again.

**It blocks nothing.** It is there so that whoever decides has seen it.

## What the author says

A block in the description, one line for each part of the app that is meant to change:

    ```flows
    checkout/*: The cart says what delivery costs
    account/sign_in: The code can be asked for again
    ```

A name alone, such as `checkout`, is every flow in it. `none` means that nothing a user sees may change.
Edit it at any time, and the report is written again. Without the block nothing is called expected.

## What the report says, worst first

| It says                                                 | What it means                                                                                                                             | What to do                                                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Not expected**                                        | A screen changed that the author didn't name. Often something shared, such as a button.                                                   | Look at it. Was it meant? If so, the author adds it with a reason. |
| **Checked less than before**                            | A flow, a step, a variant or a known issue is gone, a part is covered, a flow failed, or a file was edited that decides what is recorded. | Ask why. This is how a problem can be made invisible.              |
| **Changed, not declared**                               | The author said nothing about what may change.                                                                                            | Ask for the block.                                                 |
| **Said to change, but no screen shows it**              | It doesn't work, or no flow goes there.                                                                                                   | Ask for a flow.                                                    |
| **Changed as expected**, **New**                        | As announced, with the author's reason.                                                                                                   | See whether it looks right.                                        |
| **Unstable**                                            | It also differs when nothing changed.                                                                                                     | Give it fixed data. It hides real changes.                         |
| **Screen code changed, and no flow shows a difference** | Either nothing visible changed, or nobody looks there.                                                                                    | Fine for a refactoring.                                            |

It also says when the scope **was widened** later, and when it was first given **after a recording had
shown what changed**. Both can be fine. They are worth a second look, because an expectation written
after the result is no expectation.

"The same change is in …": the other flows show nothing that the first one doesn't. Look once.

## On the site

The link opens the pull request with everything before and after. The screenshots come first. What isn't a
screenshot is in **Details**, one line above them that is closed until you open it:

| In Details                                          | In the report on the pull request                                   |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| **No longer checked**, **Recording setup edited**   | Checked less than before                                            |
| **Expected to change, but looks the same**          | Said to change, but no screen shows it                              |
| **Screen code edited, but nothing looks different** | Screen code changed, and no flow shows a difference                 |
| **What the author expected to change**              | The block in the description. What was added later is listed apart. |

- `J` and `K` go from change to change, `Enter` opens one, `C` compares.
- `E` marks it as seen. The mark stays until a push changes that flow again.
- `5` shows only what wasn't expected.
- `P` lists the pull requests, from anywhere.

## While you wait

A check called `flows` on the pull request says when it is being compared, and then what came out, with a link
to it. Before that, `Take screenshots` is running. It is green whatever changed, and only red when nothing could be recorded or compared.

## After the merge

The branch it was merged into is recorded again, which takes a few minutes. A note above the report says where that is:

| It says                                                   | What it means                                                                                           |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ⏳ **Merged**                                             | It is being recorded. The site still shows what was before.                                             |
| ✅ **On the site**                                        | The site shows it.                                                                                      |
| ⚠️ … **some flows became what no pull request had shown** | The site shows it, but look at those flows. Two pull requests that are fine apart can do that together. |
| ⚠️ … **some flows failed**                                | The site shows the rest.                                                                                |
| ❌ **Merged, but the site doesn't show it**               | It could not be recorded or published. The site still shows what was before.                            |

For the first of the two warnings the workflow `goldenflows-update-site` is red too, and names the flows. What was merged
is published all the same.
