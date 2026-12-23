import 'package:flutter/material.dart';
import 'package:flutter_demo/src/screens/cart_screen.dart';
import 'package:flutter_demo/src/screens/product_screen.dart';
import 'package:flutter_demo/src/shop.dart';
import 'package:flutter_demo/src/shop_api.dart';

class ProductsScreen extends StatefulWidget {
  const ProductsScreen({super.key});

  @override
  State<ProductsScreen> createState() => _ProductsScreenState();
}

class _ProductsScreenState extends State<ProductsScreen> {
  Future<List<Product>>? _products;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _products ??= ShopScope.of(context).api.products();
  }

  void _load() {
    final Future<List<Product>> products = ShopScope.of(context).api.products()
      // The list shows a failure, but it only listens from the next frame on.
      ..ignore();
    setState(() {
      _products = products;
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Today in the shop'), actions: const [CartButton()]),
    body: FutureBuilder(
      future: _products,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return _Message(
            icon: Icons.cloud_off_outlined,
            title: 'We could not load the shop',
            text: 'Check your connection and try again.',
            onRefresh: _load,
          );
        }
        final List<Product> products = snapshot.requireData;
        if (products.isEmpty) {
          return _Message(
            icon: Icons.shopping_basket_outlined,
            title: 'The shelves are empty',
            text: 'New products arrive every morning at eight.',
            onRefresh: _load,
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: products.length,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (context, index) => _ProductCard(products[index]),
        );
      },
    ),
  );
}

class _ProductCard extends StatelessWidget {
  const _ProductCard(this.product);

  final Product product;

  @override
  Widget build(BuildContext context) {
    final TextTheme text = Theme.of(context).textTheme;
    return Card(
      clipBehavior: Clip.antiAlias,
      margin: EdgeInsets.zero,
      child: InkWell(
        onTap: () => Navigator.of(
          context,
        ).push(MaterialPageRoute<void>(builder: (_) => ProductScreen(product: product))),
        child: Row(
          spacing: 16,
          children: [
            ProductPicture(product, size: 88),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(product.name, style: text.titleMedium),
                  Text(price(product.cents), style: text.bodyMedium),
                ],
              ),
            ),
            const Padding(padding: EdgeInsets.all(12), child: Icon(Icons.chevron_right)),
          ],
        ),
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message({
    required this.icon,
    required this.title,
    required this.text,
    required this.onRefresh,
  });

  final IconData icon;
  final String title;
  final String text;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: 12,
        children: [
          Icon(icon, size: 56, color: Theme.of(context).colorScheme.outline),
          Text(title, style: Theme.of(context).textTheme.titleLarge, textAlign: TextAlign.center),
          Text(text, textAlign: TextAlign.center),
          TextButton(onPressed: onRefresh, child: const Text('Refresh')),
        ],
      ),
    ),
  );
}
