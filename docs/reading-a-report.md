# Reading a report

Every pull request that touches code gets one, in its description. An agent gets the same one from
`golden-flows check` before it opens the pull request. It says what the app looks like now that it
didn't before, held against what the author said would change.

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

The link opens the pull request with everything before and after.

- `J` and `K` go from change to change, `Enter` opens one, `C` compares.
- `E` marks it as seen. The mark stays until a push changes that flow again.
- `5` shows only what wasn't expected.
- `P` lists the pull requests, from anywhere.

## After the merge

The main branch is recorded again. When it became something that no pull request had shown, for
instance because two of them only clash together, the workflow `flows-main` fails and names the flows.
