# 1. A small validator of our own

**Decision:** `core` checks documents with about 200 lines of its own instead of a JSON Schema library.

**Why:** the same check runs in the CLI, in CI and in the browser, where every kilobyte counts, and it
names each problem in words a person can act on. The conformance samples hold those words.

**The risk** is that it disagrees with the standard. So a test runs Ajv next to it on every sample, and
another fails when a schema uses a keyword our validator doesn't know.
