# Corner Shop, the Flutter demo

A small shop with made-up data. It uses the Flutter SDK the way any project would, and nothing
internal to it.

```bash
pnpm --filter @goldenflows/flutter-demo test     # run the flows and check what they record
pnpm --filter @goldenflows/flutter-demo record   # write them to .goldenflows/recording/
node ../../scripts/flutter.ts run -d chrome       # use the shop; the sign-in code is 246810
```

`tool/practices.ts` has pull requests that do right and wrong things, such as deleting a flow or
covering a screen, and what the report has to say about each. `pnpm practice` judges all of them.

`tool/versions.ts` has a made-up history, for the demo on the public page. The same history is a
[real repository on GitHub](https://github.com/ccosnean/corner-shop), so its pull requests and commits can be opened from
the demo, and the other way around. After a change here, put it there again before the page:

```bash
pnpm --filter @goldenflows/flutter-demo history              # makes it
pnpm --filter @goldenflows/flutter-demo publish-shop         # says what it would do; --yes does it
```

- `lib/`: the app. Everything outside it is behind `ShopApi`.
- `test/support/shop.dart`: the fake shop the flows run against. It also says what each flow is
  based on, so the conditions people read can't drift from the data.
- `test/flows/<feature>/`: the flows.
