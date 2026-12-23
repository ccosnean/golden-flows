import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'products_empty',
    title: 'Products: nothing for sale',
    kind: FlowKind.happy,
    tags: ['empty-state'],
    (tester, flow) async {
      await const FakeShop(signedIn: true, shelves: []).open(flow, entry: 'Open the app');
      await flow.step('empty_shelves');
      await flow.tap(find.text('Refresh'), 'Refresh');
      await flow.step(
        'still_empty_shelves',
        note: 'Still nothing for sale.',
        problem: 'Nothing says the list was refreshed.',
      );
    },
  );
}
