# 11. The guard compares with what was said, and only reports

**Decision:** a pull request says which flows it means to change. The tool compares the recording with
the main line where the work left it, and sorts every difference by that. Its verdict blocks nothing.

**Why:** "12 flows changed" says little when an agent did the work. "One of them wasn't meant to" does.
And a check that blocks gets switched off at its first false alarm.

**What follows:**

- What makes the check see less is reported as loudly as a change: a deleted flow, a new cover, a flow
  that failed, an edited workflow. Otherwise the easiest way to a quiet report is to look away.
- The first scope is kept. A wider one, or one that came after the first recording, is allowed and said.
- Flows that show only what another flow shows already point at that one. A new header is looked at once.
- Whether every flow ran is what GitHub says about the run, never what the recording says of itself.

**The cost:** the author has to say what they mean to change, and a wrong scope gives a wrong report.
