import 'package:flutter/material.dart';
import 'package:flutter_demo/src/screens/products_screen.dart';
import 'package:flutter_demo/src/screens/sign_in_screen.dart';
import 'package:flutter_demo/src/shop.dart';
import 'package:flutter_demo/src/shop_api.dart';

class ShopApp extends StatefulWidget {
  const ShopApp({super.key, required this.api, this.signedIn = false, this.payLater = false});

  final ShopApi api;

  /// Whether the customer is signed in from an earlier visit.
  final bool signedIn;

  /// The feature flag `pay_later`: whether the cart offers to pay in 30 days.
  final bool payLater;

  @override
  State<ShopApp> createState() => _ShopAppState();
}

class _ShopAppState extends State<ShopApp> {
  late final Shop _shop = Shop(widget.api, payLater: widget.payLater);

  @override
  void dispose() {
    _shop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ShopScope(
    shop: _shop,
    child: MaterialApp(
      title: 'Corner Shop',
      debugShowCheckedModeBanner: false,
      theme: _theme(Brightness.light),
      darkTheme: _theme(Brightness.dark),
      home: widget.signedIn ? const ProductsScreen() : const SignInScreen(),
    ),
  );
}

ThemeData _theme(Brightness brightness) => ThemeData(
  colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1F6F54), brightness: brightness),
  appBarTheme: const AppBarTheme(centerTitle: false),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
  ),
  inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
);
