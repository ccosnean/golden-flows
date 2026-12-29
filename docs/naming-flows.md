# Expected or not, and why names matter

A report calls each change **expected** or **not expected**. It doesn't understand your app, and it doesn't guess. It
compares two lists:

1. the flows whose pictures changed;
2. the names that the author wrote down.

So the names of your flows decide how much a report can tell you.

## An example, step by step

A small shop has three flows. Each is a test that taps through the app, with a picture of every screen:

| Flow              | Its screens                     |
| ----------------- | ------------------------------- |
| `catalog/browse`  | **Products**, bread             |
| `account/sign_in` | Email, code, **products**       |
| `checkout/pay`    | **Products**, bread, cart, paid |

1. **Someone is asked for a change:** "In the catalog, say 'Fresh today' instead of 'Today in the shop'."
2. **They change the code.** It is one line, on the screen with the products.
3. **They say what is meant to change,** in the description of the pull request:

   ````
   ```flows
   catalog/*: The shop has a warmer title
   ```
   ````

4. **CI records all flows again,** and compares every picture with the one from where the work started. The title is in
   all three flows, so all three changed.
5. **Each changed flow is held against the list.** Does its name fit `catalog/*`?

   | Changed           | Fits | The report says  |
   | ----------------- | ---- | ---------------- |
   | `catalog/browse`  | Yes  | Expected         |
   | `account/sign_in` | No   | **Not expected** |
   | `checkout/pay`    | No   | **Not expected** |

6. **A person looks at the two.** Should the title be the same everywhere? Then the author adds both names with a
   reason, and the report shows that the scope was widened. Was it only meant for the catalog? Then the code is wrong.

"Not expected" means that somebody should look, not that it is a mistake. "Expected" means that it was announced, not
that it looks right.

## What a good name does

A name is `<feature>/<flow>`: the folder of the test, and the first argument of `flowTest`. With good names a scope can
be short and still exact:

| The flows are called                              | "I changed how a card is declined" becomes | What slips through                |
| ------------------------------------------------- | ------------------------------------------ | --------------------------------- |
| `checkout/pay`, `checkout/payment_declined`       | `checkout/payment_declined`                | Nothing                           |
| `app/test_1`, `app/test_2`, and all else in `app` | `app/*`                                    | **Every change in the whole app** |

With one big folder, or with names that say nothing, people write `*`. Then everything is expected, and the report is
always quiet.

## The convention

**The folder is a part of the product,** in the words of the people who use it: `account`, `catalog`, `checkout`.

- Not a part of the code (`widgets`, `blocs`), a team, a sprint or a ticket. Those change, and nobody announces "I
  changed `sprint_12`".
- Is the folder's name true for every flow in it? Someone who writes `checkout/*` means all of them.
- Do changes to a folder often need only half of it? Then it is two parts. Is there one flow in each folder? Then they
  are too small.
- No `misc`, `common`, `other` or `app`.

**The flow is what happens in it,** and how it ends when that isn't the usual way:

| Instead of           | Write              | Because                                        |
| -------------------- | ------------------ | ---------------------------------------------- |
| `test_2`, `new_flow` | `payment_declined` | The report should make sense without the code  |
| `payment_screen`     | `pay`              | A flow goes through many screens               |
| `tap_pay_button`     | `pay_later`        | Buttons change, what people want to do doesn't |
| `declined`           | `payment_declined` | It has to be clear in a list, next to others   |

- Give flows that belong together the same start: `sign_in`, `sign_in_wrong_code`. Then `account/sign_in*` is about
  those, and leaves the rest of `account` out.
- Lowercase letters, digits and `_`.

**A step is what the user sees:** `code_refused`, not `tap_continue`. Steps aren't in a scope, but a report names them.

## How a name is matched

| In the block                | Which flows it is about                                     |
| --------------------------- | ----------------------------------------------------------- |
| `checkout/pay`              | Only that one                                               |
| `checkout/*`, or `checkout` | Every flow in the folder `checkout`                         |
| `account/sign_in*`          | Those in `account` that start with `sign_in`                |
| `*`                         | Everything. Only for a change like a new framework or theme |
| `none`                      | Nothing a user sees may change                              |

Watch out for a name that is also the start of another: `checkout/pay*` is about `payment_declined` too.

## When a name isn't right anymore

Rename it, and say what it was called. It keeps its history, and doesn't count as a flow that was removed:

```dart
flowTest('pay_later', renamedFrom: ['checkout/flow_3'], …);
```

Do that in a pull request of its own. With other changes in it, nobody can tell what the new name is about.

## What good names can't do

- **A screen that many flows go through changes all of them.** That is no fault of the names. It is what the report is
  for.
- **A scope can be too wide on purpose or by habit.** Look at the block before you look at the report.
- **What has no flow isn't compared.**
