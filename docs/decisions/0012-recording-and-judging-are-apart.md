# 12. Recording and judging are two workflows

**Replaced by [decision 16](0016-two-workflows-and-one-branch.md)**: they are two jobs of one workflow now.

**Decision:** one workflow records a pull request, with its own code and without any rights. Another one,
always as it is on the main branch, compares, publishes and writes the report. It never runs or checks
out code of the pull request.

**Why:** whoever writes a pull request, person or agent, controls everything its own workflow does. If
that one could publish, it could publish anything, or judge itself.

**What follows:**

- The recording is data from a stranger. It is checked against the format, with limits on sizes and
  counts, and its text can't become a link or a mention in the report.
- Access to the bucket is tied to workflows on the main branch, not to the repository.
- A tag can point at any commit, so the workflow of a tag only asks the one on main to mark the release.

**The cost:** a change to the workflows themselves shows its effect only after it is merged.
