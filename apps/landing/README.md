# The public page

[goldenflows.web.app](https://goldenflows.web.app): what Golden Flows does, a live demo, and texts for agents. It is static,
and has nothing to do with the shared sites that people host themselves.

- `src/`: the page, and `agents.md` for agents that add Golden Flows to an app. `llms.txt` lists what there is to read.
- `scripts/build.ts`: makes `out/`. Every picture comes from what the demo in `examples/flutter_demo` recorded, and the
  demo on the page is the viewer as it is.
- `scripts/site.ts`: its address. The packages, the guides and this file name it too.
- `src/preview.png`: what a link to the page looks like elsewhere. `node scripts/preview.ts` takes it again.

```bash
pnpm page                                          # records the demo when needed, and builds
pnpm --filter @goldenflows/landing serve          # shows it, with the headers of the real one
```

Every merge into `main` [puts it there](../../docs/releasing.md). By hand, as an owner of its Firebase project:

```bash
cd apps/landing
pnpm --filter @goldenflows/deploy-firebase exec firebase deploy --config "$PWD/firebase.json" \
  --project <project> --only hosting
```
