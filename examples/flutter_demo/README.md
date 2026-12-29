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

- `lib/`: the app. Everything outside it is behind `ShopApi`.
- `test/support/shop.dart`: the fake shop the flows run against. It also says what each flow is
  based on, so the conditions people read can't drift from the data.
- `test/flows/<feature>/`: the flows.
