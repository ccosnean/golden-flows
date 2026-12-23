# Working in this repo

- Read `PLAN.md` for the design. Build only the phase that was asked for.
- `pnpm check` must pass before you say something is done.
- **The format comes first.** Change `spec/schema`, then the samples in `spec/conformance`, then run
  `pnpm --filter @golden-flows/core generate`, then the SDKs. A change an older reader can't read
  raises the version.
- SDKs only write files. No network, git or tokens in them.
- `examples/` uses only the public API of the SDKs. If something is awkward there, fix the SDK.
- No names of companies or of projects that use this tool, anywhere.
- An error says what is wrong and what to do about it.
- Tests come with the code. Don't skip one, and don't loosen a check to make it pass.
