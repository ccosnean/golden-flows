# 5. Replacing one file publishes a build

**Decision:** the index names histories and search data by the SHA-256 of their content, and they are
stored like pictures. Only `index/<line>.json` is ever replaced.

**Why:** with histories at fixed addresses, someone who opened the site during an upload could get an
old index with new histories, whose version numbers don't match. Now a reader has all of a build or
nothing of it, and everything but one small file can be cached forever.

**The cost:** histories that nothing names anymore stay until `gc` removes them (phase 5).
