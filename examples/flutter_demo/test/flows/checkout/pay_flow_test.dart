import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest('pay', title: 'Pay with the saved card', kind: FlowKind.happy, tags: ['payment'], (
    tester,
    flow,
  ) async {
    await const FakeShop(signedIn: true).open(flow, entry: 'Open the app');
    await flow.step('products');
    await flow.tap(find.text('Sourdough bread'), 'Sourdough bread');
    await flow.step('product');
    await flow.tap(find.text('Add to cart'), 'Add to cart');
    await flow.step('added_to_cart');
    await flow.tap(find.byTooltip('Cart').last, 'Cart', description: 'Tap the cart');
    await flow.step('cart');
    await flow.tap(find.text('Pay € 5.50'), 'Pay € 5.50');
    await flow.step('paid');
  });
}
