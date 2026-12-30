# 10. The single binary is Node with the CLI inside

**Taken back after 0.4.2:** there is no single binary anymore. The command is on npm, hardly anybody took the file, and
a release had to wait for a computer of every platform.

**Decision:** `pnpm binary` bundles the CLI and the viewer into a copy of Node, with Node's own feature
for that. Each platform's binary is made on that platform.

**Why:** a Flutter project shouldn't have to install Node, and what runs is the same runtime the tests
use. Other tools that make binaries bring a runtime of their own, with differences we would find late.

**The cost:** the file is about 120 MB, 38 MB compressed, and it can't be made for another platform.
