import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';

import '../../support/shop.dart';

void main() {
  flowTest(
    'payment_declined',
    title: 'Pay: the bank declines the card',
    kind: FlowKind.unhappy,
    tags: ['payment', 'rejected'],
    outcome: 'Nothing is charged, and the cart is kept.',
    (tester, flow) async {
      await const FakeShop(
        signedIn: true,
        declined: 'Your bank declined the payment. You were not charged.',
      ).open(flow, entry: 'Open the app');
      await flow.step('products');
      await flow.tap(find.text('Coffee beans, 250 g'), 'Coffee beans, 250 g');
      await flow.step('product');
      await flow.tap(find.text('Add to cart'), 'Add to cart');
      await flow.step('added_to_cart');
      await flow.tap(find.byTooltip('Cart').last, 'Cart', description: 'Tap the cart');
      await flow.step('cart');
      await flow.tap(find.text('Pay € 12.90'), 'Pay € 12.90');
      await flow.step('declined', note: 'The coffee is still in the cart, and Pay is on again.');
    },
  );
}
