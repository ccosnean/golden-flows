import 'package:flutter_demo/src/products.dart';
import 'package:flutter_demo/src/shop_api.dart';

/// The shop when the demo runs on its own: made-up data and a short wait.
final class DemoShopApi implements ShopApi {
  static const Duration _wait = Duration(milliseconds: 500);

  @override
  Future<void> sendCode(String email) => Future.delayed(_wait);

  @override
  Future<void> signIn(String email, String code) async {
    await Future<void>.delayed(_wait);
    if (code != '246810') throw const ShopException('That code is not right. Try 246810.');
  }

  @override
  Future<List<Product>> products() => Future.delayed(_wait, () => sampleProducts);

  @override
  Future<void> pay(List<Product> products) => Future.delayed(_wait);
}
