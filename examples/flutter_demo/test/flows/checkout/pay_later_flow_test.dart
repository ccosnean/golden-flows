import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'pay_later',
    title: 'Pay in 30 days',
    kind: FlowKind.happy,
    flags: {'pay_later': true},
    tags: ['payment'],
    (tester, flow) async {
      await const FakeShop(signedIn: true, payLater: true).open(flow, entry: 'Open the app');
      await flow.step('products');
      await flow.tap(find.text('Sourdough bread'), 'Sourdough bread');
      await flow.step('product');
      await flow.tap(find.text('Add to cart'), 'Add to cart');
      await flow.step('added_to_cart');
      await flow.tap(find.byTooltip('Cart').last, 'Cart', description: 'Tap the cart');
      await flow.step('cart');
      await flow.tap(find.text('Pay in 30 days'), 'Pay in 30 days');
      await flow.step('paid', problem: 'It does not say when the money is due.');
    },
  );
}
