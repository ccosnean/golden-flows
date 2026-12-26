# 15. A project can only reach its own folder

**Decision:** projects share one bucket. Each has a folder in it, made a managed folder of Cloud Storage, and
two accounts whose permissions are on that folder. `connect` in `deploy/firebase` makes all of it.

**Why:** what runs in the repository of one project must not be able to change what people see of another.

| What else                                | Why not                                                                                                                                             |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conditions on the bucket                 | Listing files can't be limited to a folder: Google says that its condition for that "will work incorrectly" outside of Credential Access Boundaries |
| A bucket for each project                | The site would need to know each one, and a new project a deploy                                                                                    |
| One entry for all repositories on GitHub | Its condition would have to name them all, so connecting one would change it for the others                                                         |

**What follows:**

- The name of a folder has at most 22 characters, because the names of accounts are short.
- A condition still keeps the account of pull requests away from the main line, inside the folder.
- The site itself reads the whole bucket. Whoever may sign in sees every project.
