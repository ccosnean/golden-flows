import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'products_offline',
    title: 'Products: no connection',
    kind: FlowKind.unhappy,
    tags: ['failed-request'],
    (tester, flow) async {
      await const FakeShop(signedIn: true, offline: true).open(flow, entry: 'Open the app');
      await flow.step('could_not_load');
      await flow.tap(find.text('Refresh'), 'Refresh');
      await flow.step('still_could_not_load', note: 'Still no connection.');
    },
  );
}
