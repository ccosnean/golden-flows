import 'package:flutter/material.dart';
import 'package:flutter_demo/src/shop.dart';
import 'package:flutter_demo/src/shop_api.dart';

/// Opens the cart, and shows how much is in it.
class CartButton extends StatelessWidget {
  const CartButton({super.key});

  @override
  Widget build(BuildContext context) {
    final int count = ShopScope.of(context).cart.length;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: IconButton(
        tooltip: 'Cart',
        onPressed: () =>
            Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CartScreen())),
        icon: Badge.count(
          count: count,
          isLabelVisible: count > 0,
          child: const Icon(Icons.shopping_cart_outlined),
        ),
      ),
    );
  }
}

class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  bool _busy = false;
  bool _paid = false;
  String? _error;

  Future<void> _pay(Shop shop) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    String? error;
    try {
      await shop.api.pay(shop.cart);
    } on ShopException catch (exception) {
      error = exception.message;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _paid = error == null;
      _error = error;
    });
    if (error == null) shop.empty();
  }

  @override
  Widget build(BuildContext context) {
    final Shop shop = ShopScope.of(context);
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Your cart')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 16,
            children: [
              if (_error case final String error) _Declined(error),
              if (_paid)
                Text('Thank you! Your order is on its way.', style: theme.textTheme.titleLarge)
              else if (shop.cart.isEmpty)
                Text('Your cart is empty.', style: theme.textTheme.titleLarge),
              for (final product in shop.cart)
                Row(
                  children: [
                    Expanded(child: Text(product.name, style: theme.textTheme.bodyLarge)),
                    Text(price(product.cents), style: theme.textTheme.bodyLarge),
                  ],
                ),
              if (shop.cart.isNotEmpty) ...[
                const Divider(),
                Row(
                  children: [
                    Expanded(child: Text('Total', style: theme.textTheme.titleMedium)),
                    Text(price(shop.total), style: theme.textTheme.titleMedium),
                  ],
                ),
                const Spacer(),
                const Text('You pay with your saved card, ending in 4242.'),
                if (_busy) const LinearProgressIndicator(),
                FilledButton(
                  onPressed: _busy ? null : () => _pay(shop),
                  child: Text('Pay ${price(shop.total)}'),
                ),
                if (shop.payLater)
                  OutlinedButton(
                    onPressed: _busy ? null : () => _pay(shop),
                    child: const Text('Pay in 30 days'),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Declined extends StatelessWidget {
  const _Declined(this.message);

  final String message;

  @override
  Widget build(BuildContext context) {
    final ColorScheme colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: colors.errorContainer,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        spacing: 12,
        children: [
          Icon(Icons.error_outline, color: colors.onErrorContainer),
          Expanded(
            child: Text(message, style: TextStyle(color: colors.onErrorContainer)),
          ),
        ],
      ),
    );
  }
}
