import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_demo/src/screens/cart_screen.dart';
import 'package:flutter_demo/src/shop.dart';
import 'package:flutter_demo/src/shop_api.dart';

class ProductScreen extends StatelessWidget {
  const ProductScreen({super.key, required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    final Shop shop = ShopScope.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final bool added = shop.has(product);
    // On a short screen the button below it has to fit as well.
    final double pictureHeight = math.min(280, MediaQuery.sizeOf(context).height * 0.33);
    return Scaffold(
      appBar: AppBar(actions: const [CartButton()]),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 12,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: ProductPicture(product, size: pictureHeight, width: double.infinity),
              ),
              const SizedBox(height: 4),
              Text(product.name, style: text.headlineSmall),
              Text(price(product.cents), style: text.titleLarge),
              Text(product.description, style: text.bodyLarge),
              const Spacer(),
              FilledButton.icon(
                onPressed: added ? null : () => shop.add(product),
                icon: Icon(added ? Icons.check : Icons.add),
                label: Text(added ? 'In your cart' : 'Add to cart'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ProductPicture extends StatelessWidget {
  const ProductPicture(this.product, {super.key, required this.size, this.width});

  final Product product;
  final double size;
  final double? width;

  @override
  Widget build(BuildContext context) => Container(
    width: width ?? size,
    height: size,
    color: product.color,
    child: Icon(product.icon, size: size * 0.45, color: const Color(0xFF5B4636)),
  );
}
