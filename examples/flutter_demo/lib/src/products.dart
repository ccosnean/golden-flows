import 'package:flutter/material.dart';
import 'package:flutter_demo/src/shop_api.dart';

const List<Product> sampleProducts = [
  Product(
    id: 'bread',
    name: 'Sourdough bread',
    description: 'Baked this morning. Keeps for three days in a paper bag.',
    cents: 550,
    icon: Icons.bakery_dining_outlined,
    color: Color(0xFFF6E3C5),
  ),
  Product(
    id: 'coffee',
    name: 'Coffee beans, 250 g',
    description: 'A medium roast with notes of cocoa and orange.',
    cents: 1290,
    icon: Icons.coffee_outlined,
    color: Color(0xFFE5D5CB),
  ),
  Product(
    id: 'eggs',
    name: 'Eggs, box of six',
    description: 'From the farm down the road. Free range.',
    cents: 320,
    icon: Icons.egg_outlined,
    color: Color(0xFFFDF0D2),
  ),
  Product(
    id: 'flowers',
    name: 'Seasonal flowers',
    description: 'Whatever is in bloom, tied by hand.',
    cents: 1800,
    icon: Icons.local_florist_outlined,
    color: Color(0xFFF7D9E0),
  ),
];
