# A first flow

In `test/flows/home/open_flow_test.dart`, with your own package and widget:

```dart
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenflows/goldenflows.dart';
import 'package:my_app/main.dart';

void main() {
  flowTest('open_settings', title: 'Open the settings', kind: FlowKind.happy, (tester, flow) async {
    await flow.start(const MyApp(), entry: 'Open the app');
    await flow.step('home');
    await flow.tap(find.text('Settings'), 'Settings');
    await flow.step('settings');
  });
}
```

Record it, and open it in a browser:

```bash
GOLDENFLOWS_OUT=$PWD/.goldenflows/recording flutter test --tags flow
npx goldenflows serve
```

[A small shop](https://github.com/ccosnean/golden-flows/tree/main/examples/flutter_demo) has many more, on several
screens and in dark mode.
