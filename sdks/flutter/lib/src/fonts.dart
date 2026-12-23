import 'dart:convert';

import 'package:flutter/services.dart';

/// The names Flutter asks for when an app leaves the font to the device.
const List<String> _deviceFonts = [
  'Roboto',
  '.SF Pro Text',
  '.SF Pro Display',
  '.SF UI Text',
  '.SF UI Display',
  'CupertinoSystemText',
  'CupertinoSystemDisplay',
  'Segoe UI',
];

final Set<String?> _loadedFor = {};

/// `flutter test` draws every letter as a block until its font is loaded. This
/// loads the fonts in the app's `pubspec.yaml`, and [systemFont] under the
/// names of the device's own. Does nothing the second time.
Future<void> loadAppFonts({String? systemFont}) async {
  if (!_loadedFor.add(systemFont)) return;

  final manifest = jsonDecode(await rootBundle.loadString('FontManifest.json')) as List<Object?>;
  final Map<String, List<String>> families = {
    for (final entry in manifest.cast<Map<String, Object?>>())
      entry['family']! as String: [
        for (final font in (entry['fonts']! as List<Object?>).cast<Map<String, Object?>>())
          font['asset']! as String,
      ],
  };
  for (final MapEntry(key: family, value: assets) in families.entries) {
    await _load(family, assets);
  }
  if (systemFont == null) return;

  final List<String>? assets = families[systemFont];
  if (assets == null) {
    throw StateError(
      'GoldenFlowsConfig.systemFont is "$systemFont", which is not a font family in pubspec.yaml. '
      'It has: ${families.keys.join(', ')}.',
    );
  }
  for (final family in _deviceFonts.where((family) => !families.containsKey(family))) {
    await _load(family, assets);
  }
}

Future<void> _load(String family, List<String> assets) {
  final FontLoader loader = FontLoader(family);
  assets.map(rootBundle.load).forEach(loader.addFont);
  return loader.load();
}
