# 9. A pull request is a line of its own

**Decision:** the store keeps every pull request next to the main line, as a line with two versions: main
where the pull request left it, and its newest build. The viewer opens any line, and the first part of
an address names it: `#/pull-18/flow/checkout/pay`.

**Why:** a separate site for each pull request loses its place as soon as a link forgets which one it is
about, and has no way to the others. As a line, the same pages, filters and comparisons work in it.

**What follows:**

- Its builds are kept apart from those of main, so they never show up in the history.
- It is compared with where it left main, not with main as it is now: what others merged is not its work.
- It counts as merged once main has a build with its number, so nothing has to tell the store.

**The cost:** only the newest build of a pull request can be looked at, not each push.
