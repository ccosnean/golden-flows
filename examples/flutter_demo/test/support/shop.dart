import 'package:flutter/widgets.dart';
import 'package:flutter_demo/src/app.dart';
import 'package:flutter_demo/src/products.dart';
import 'package:flutter_demo/src/shop_api.dart';
import 'package:golden_flows/golden_flows.dart';

/// The shop a flow runs against: who the customer is and how the shop answers.
final class FakeShop implements ShopApi {
  const FakeShop({
    this.signedIn = false,
    this.shelves = sampleProducts,
    this.offline = false,
    this.declined,
    this.payLater = false,
  });

  /// Whether the customer is signed in from an earlier visit.
  final bool signedIn;

  /// What is for sale.
  final List<Product> shelves;

  /// Whether the products can't be reached.
  final bool offline;

  /// Why the bank refuses the card, when it does.
  final String? declined;

  /// The feature flag `pay_later`.
  final bool payLater;

  static const String code = '246810';

  /// Opens the app on this shop. The flow's conditions are read from the shop
  /// itself, so what people read is what was recorded.
  Future<void> open(FlowRecorder flow, {required String entry}) {
    flow.given({
      'account': signedIn ? 'signed in' : 'signed out',
      if (offline) 'connection': 'offline' else if (shelves.isEmpty) 'products': 'none',
      if (declined != null) 'card': 'declined by the bank',
    });
    return flow.start(
      ShopApp(api: this, signedIn: signedIn, payLater: payLater),
      entry: entry,
    );
  }

  @override
  Future<void> sendCode(String email) async {}

  @override
  Future<void> signIn(String email, String code) async {
    if (code != FakeShop.code) throw const ShopException('That code is not right.');
  }

  @override
  Future<List<Product>> products() async {
    if (offline) throw const ShopException('No connection.');
    return shelves;
  }

  @override
  Future<void> pay(List<Product> products) async {
    if (declined case final String reason) throw ShopException(reason);
  }
}

/// The field or button with the key [name].
ValueKey<String> named(String name) => ValueKey(name);
