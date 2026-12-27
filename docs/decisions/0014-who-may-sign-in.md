# 14. Who may sign in is a list of rules in Firestore

**Decision:** everybody signs in with Google, through Firebase Authentication. Then the gateway looks for a
rule that lets them in. A rule is an address, in which a `*` in front of the @ stands for any text:

| Rule                   | Who gets in                                            |
| ---------------------- | ------------------------------------------------------ |
| `*@example.com`        | Everyone whose account the company's Workspace manages |
| `design-*@example.com` | Some of them                                           |
| `robin@gmail.com`      | One person, with any Google account                    |

Each rule is a document in the collection `access` of Firestore. The name of the document is the rule, and
a field `projects` can limit it to some of them. An owner adds and deletes them on the settings page of a
project, or in the Firebase console.

**Why:** some companies have a domain, others only have people. Whoever runs the site can change this without
the repo, a terminal or a deploy, and what publishes flows can't touch it.

| Where else                            | Why not                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `site.json`                           | Taking someone out needs a deploy, from the computer that has the file                             |
| The bucket                            | It holds what programs publish. Who may see that should not lie next to it                         |
| The users of Firebase Authentication  | Anyone who tries to sign in is added                                                               |
| A mark on those users (custom claims) | Only documented for code, not for the console                                                      |
| Remote Config, for servers            | It has a console and a history, but is a preview, and its guides don't say that apps can't read it |

**What follows:**

- The gateway asks on every request, and keeps the rules for a minute. Who is taken off is out within that
  minute, whatever their session says.
- Without rules, or when Firestore doesn't answer, nobody gets in. What isn't a rule lets nobody in, and the
  function's log names it. A `*` after the @ isn't one.
- **A rule with a `*` only lets in accounts that a Google Workspace manages.** Anyone can make a private
  Google account with a work address, and it stays verified after they leave. Google says that
  [the address isn't enough](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
  What proves it is `hd` in Google's own token, so the sign-in page sends that along with Firebase's.
- That is checked when someone signs in, not again while they stay signed in.
- **A session lasts until someone signs out**, or doesn't come for 400 days, which is as long as a browser keeps
  a cookie. Firebase's own session cookies end after 14 days at most, so the site keeps its own, in the
  collection `sessions`: a fingerprint of the cookie, and whose it is. Signing out ends it at once, also for a
  copy of the cookie.
- So nothing ends the session of someone who left a company but whom a rule with a `*` still lets in. The
  gateway asks Firebase for the account every minute, and disabling it there does.

**The cost:** Firestore is one more thing to switch on. A company with mail elsewhere has to name its people
one by one, and take them off when they leave. The only role is
[owner](0015-programs-publish-with-a-key.md).
