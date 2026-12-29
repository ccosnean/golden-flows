# goldenflows for Flutter

Records user journeys as pictures inside `flutter test`. A flow is one journey: the real screens,
tapped and typed through with made-up data, with a picture of each screen.

## Set up

It works with Flutter 3.35 and newer:

```bash
flutter pub add dev:goldenflows
```

That is enough for a first flow. The
[quick start](https://github.com/ccosnean/goldenflows/blob/main/docs/quick-start.md) has one, and the command that
shows it.

To change how your app is recorded, say it once in `test/flutter_test_config.dart`:

```dart
import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:goldenflows/goldenflows.dart';

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  GoldenFlows.configure(const GoldenFlowsConfig(size: Size(360, 800)));
  await testMain();
}
```

Fonts in your `pubspec.yaml` are drawn as they are. Where the app leaves the font to the device, it is the
Roboto that comes with Flutter; `systemFont: 'Inter'` uses one of yours instead.

`GoldenFlowsConfig` also takes `size`, `wrap`, `beforeFlow`, `afterFlow` and `preload` (pictures the
app shows).

### Several screens, themes, languages

Each way your flows differ is an axis, and the viewer shows a control for each:

```dart
GoldenFlowsConfig(
  axes: [
    FlowAxis('screen', [
      FlowOption('phone', size: Size(393, 852)),
      FlowOption('small-phone', size: Size(320, 568)),
      FlowOption('tablet', size: Size(834, 1194)),
    ]),
    FlowAxis('theme', [
      FlowOption('light', brightness: Brightness.light),
      FlowOption('dark', brightness: Brightness.dark),
    ]),
    FlowAxis('text-size', [FlowOption('normal'), FlowOption('large')]),
  ],
  skip: [
    {'screen': 'small-phone', 'theme': 'dark'},
  ],
  wrap: (app, variant) => MyTheme(largeText: variant.options['text-size'] == 'large', child: app),
)
```

- Every flow is recorded in every combination, except those in `skip`.
  `flowTest(…, only: {'screen': {'tablet'}})` limits one flow.
- An option sets a size, density, brightness or locale. One that sets nothing means what your `wrap`
  makes of it.
- The first option of each axis is the default. Add new options after it: histories follow the names.

## Write a flow

In a file that ends in `_flow_test.dart`. The folder it is in is the flow's feature.
[Names decide how much a report can tell you](https://github.com/ccosnean/goldenflows/blob/main/docs/naming-flows.md).

```dart
flowTest('sign_in', title: 'Sign in', kind: FlowKind.happy, (tester, flow) async {
  flow.given({'account': 'verified'});
  await flow.start(const MyApp(), entry: 'Open the app');
  await flow.step('empty_form');
  await flow.enterText(find.byType(TextField), 'robin@example.com', into: 'Email');
  await flow.step('email_entered');
  await flow.tap(find.text('Continue'), 'Continue');
  await flow.step('home');
});
```

- **One action leads from a screen to the next.** After typing, the screen has changed: record it.
- Name a step after what the user sees (`email_entered`), not after what was tapped.
- `note:` says what the picture doesn't show, `problem:` what is wrong on the screen.
- `flow.action('Scroll to the total', type: FlowActionType.scroll)` before anything done directly on
  `tester`.
- Give the app fakes instead of its server, in `beforeFlow` or in the widget you start with. Plugins have no
  phone behind them in a test either.
- **Fix the time and anything random.** The SDK pumps the frames, but `DateTime.now()` is the real time: give the app a
  clock from outside. Otherwise a screen changes when nobody changed it.
- `settle: false` on a screen that never stops moving.
- `masks: {find.byType(LiveMap): 'The map loads its own pictures'}` covers what can't be drawn the
  same twice. Nobody sees a change behind it, so fixed data is better. The report names each new one.

## Run it

| Command                                                                | What it does                                              |
| ---------------------------------------------------------------------- | --------------------------------------------------------- |
| `flutter test`                                                         | Runs every journey. A broken one fails.                   |
| `GOLDENFLOWS_OUT=$PWD/.goldenflows/recording flutter test --tags flow` | Also writes the recording to that folder. Empty it first. |

`GOLDENFLOWS_ONLY='checkout/*,account/sign_in'` runs only those flows.

By default pictures are recorded by CI and never committed. To commit them and compare them on every
run, set `committed: CommittedPictures(compareOn: 'macos')`, and write them with
`flutter test --update-goldens`.
