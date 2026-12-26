# 15. Programs publish through the site, with a key

**Decision:** the site has an API, and a program that publishes sends its files there with a key. An owner of
the site generates keys on the settings page of a project. Nothing but the site writes to the bucket.

- **A key is of one project.** It says nothing about any other, not even whether there is one.
- **There are two kinds.** _Publish_ may write everything of its project. _Preview_ may only write what is
  about pull requests, so what judges one can't change the main line.
- **It is shown once.** The page hides it when it is copied, and the site keeps only a fingerprint (SHA-256 of
  32 random bytes). Nobody can read one again, with access to the database neither.
- **Retracting one works at once.** The site looks a key up on every request and remembers none. The answer
  says that it was retracted, but only to whoever has the whole key.
- **What comes in is checked** before it is kept: only paths that a store has, documents that follow the format,
  pictures that are pictures, and objects whose name is the SHA-256 of their content. 20 MB is the most.

**Why:** it is the same for GitHub, another CI, or a computer. Setting up a project takes one page and no
rights in Google Cloud.

| What else                                   | Why not                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| An account of Google Cloud for each project | No secret to keep, but only for CI that can prove who it is, and each project needs an admin |
| One key for the whole site                  | Whoever has it can write in the project of others, and replacing it stops everybody          |
| Links to upload straight to the bucket      | Faster for large files, but nothing checks what comes in                                     |

**What follows:**

- Someone has to be allowed to make keys, so there are **owners**: documents in the collection `owners` of
  Firestore, by address. They see every project. `set-up --owner` adds the first one.
- The function may write now, to the bucket and the database. Before, it could only read.
- A rule about who may see the flows can name `projects`. Without that it is about all of them, as before.

**The cost:** a key is a secret, and a secret can leak. GitHub gives the secrets of a repository to any workflow
on any of its branches, so **whoever may push a branch there can get both keys.** They can publish wrong
flows to that one project. They can't read or change another, or let anybody in.
