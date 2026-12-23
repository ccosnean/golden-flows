# The viewer

A static site that shows the flows of a project. It is built once: flows are read from `data/` next to
the page, so new ones never need a new build.

- It loads `data/index/main.json`, then a flow's history when it is opened, pictures when they come
  close to the screen, and the words inside flows when someone searches.
- The whole state is in the address after `#`, so any view can be shared and the site works under any
  path.
- An address starts with the line it is about: nothing for main, `pull-<number>` for a pull request.
  A link keeps the line unless it names another, so no link can lose it (`src/pull.ts`).
- Pictures are compared in a web worker, `src/difference.worker.ts`, once they come close to the screen.
- `src/shortcuts.ts` is the only place that listens to keys. A page says what its keys do with
  `useShortcuts`, and that is also what `?` lists. Letters can be switched off there.
- An element with `data-item` is a stop for the arrow keys, `j` and `k`.
- At most 150 KB of compressed JavaScript; `pnpm build` fails over that.
- `src/filters.ts`, `src/search.ts`, `src/address.ts`, `src/variants.ts` and
  `src/pull.ts` have no React in them. The pages are tested
  in a browser, in `packages/cli/e2e`.

To work on it, serve a project with the CLI on port 4400, then run `pnpm dev` here.
