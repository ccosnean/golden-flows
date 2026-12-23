# 6. The order of builds comes from commits

**Decision:** a build lists the first-parent commits before it, back to one the store knows. The main
line is walked back from its newest commit.

**Why:** CI jobs finish in any order and are run again. Ordering by time of upload or commit date would
change the history depending on luck. A test gives the same builds in several orders and expects the
same index, byte for byte.
