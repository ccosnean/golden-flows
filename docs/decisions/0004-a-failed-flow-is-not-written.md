# 4. A flow that fails leaves nothing behind

**Decision:** pictures are kept in memory and written when the flow has reached its end without an
error, in the test or in the app. `flow.json` comes last.

**Why:** a half-written flow would look like one that lost its last screens. Nothing at all is
reported as a flow that didn't run.
