import 'package:flutter/material.dart';
import 'package:flutter_demo/src/shop_api.dart';

/// What the screens share: the api, and what is in the cart.
final class Shop extends ChangeNotifier {
  Shop(this.api, {this.payLater = false});

  final ShopApi api;
  final bool payLater;
  final List<Product> _cart = [];

  List<Product> get cart => List.unmodifiable(_cart);

  int get total => _cart.fold(0, (sum, product) => sum + product.cents);

  bool has(Product product) => _cart.contains(product);

  void add(Product product) {
    _cart.add(product);
    notifyListeners();
  }

  void empty() {
    _cart.clear();
    notifyListeners();
  }
}

/// Gives the screens below it the [Shop], and rebuilds them when it changes.
class ShopScope extends InheritedNotifier<Shop> {
  const ShopScope({super.key, required Shop shop, required super.child}) : super(notifier: shop);

  static Shop of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<ShopScope>()!.notifier!;
}
