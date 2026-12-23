import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'cart_empty',
    title: 'Cart: nothing in it',
    kind: FlowKind.happy,
    tags: ['empty-state'],
    (tester, flow) async {
      await const FakeShop(signedIn: true).open(flow, entry: 'Open the app');
      await flow.step('products');
      await flow.tap(find.byTooltip('Cart'), 'Cart', description: 'Tap the cart');
      await flow.step('empty_cart');
    },
  );
}
