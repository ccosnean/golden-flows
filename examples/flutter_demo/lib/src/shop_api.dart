import 'package:flutter/material.dart';

/// Something the shop sells.
@immutable
final class Product {
  const Product({
    required this.id,
    required this.name,
    required this.description,
    required this.cents,
    required this.icon,
    required this.color,
  });

  final String id;
  final String name;
  final String description;
  final int cents;
  final IconData icon;
  final Color color;
}

/// A request the shop answered with a no. [message] is for the customer.
final class ShopException implements Exception {
  const ShopException(this.message);

  final String message;

  @override
  String toString() => 'ShopException: $message';
}

/// Everything the app needs from outside. Tests replace it.
abstract interface class ShopApi {
  /// Sends a sign-in code to [email].
  Future<void> sendCode(String email);

  /// Signs in with the [code] that was sent to [email].
  Future<void> signIn(String email, String code);

  Future<List<Product>> products();

  /// Pays for [products] with the saved card.
  Future<void> pay(List<Product> products);
}

/// `€ 12.50`
String price(int cents) => '€ ${(cents / 100).toStringAsFixed(2)}';
