# 3. An SDK doesn't say whether a recording is complete

**Decision:** `bundle.json` has no coverage. The CLI adds it when it makes a build.

**Why:** a missing flow counts as removed only when every flow was recorded. Flutter runs each test
file in a process of its own, and none of them knows whether the others ran. Only whoever started the
whole suite does.
