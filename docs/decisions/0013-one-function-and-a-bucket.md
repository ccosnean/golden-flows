# 13. The shared site is one function and a bucket

**Decision:** the builds are files in a private bucket. One function checks the login and hands out the
viewer and those files. Whatever needs to know several things at once, such as the list of pull
requests, is computed from the rest and written again when someone else wrote it meanwhile.

**Why:** nothing to run, back up or upgrade, and the same files work from a folder on a laptop.

**What follows:**

- The function answers every request itself, also at its own address. Hosting is only the way to it.
- The bucket is part of Firebase Storage, so everything of the site is in one console. Browsers still can't read it:
  its rules refuse everybody, and the function doesn't go by them.
- Its rules know nothing of Firebase. Another host needs one more file such as `firebase.ts`.
- A publish fails when the site answers a visitor without a login.

**The cost:** every picture goes through the function once per browser.
