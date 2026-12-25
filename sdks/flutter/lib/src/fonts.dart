import 'dart:convert';
import 'dart:io';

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
/// loads the fonts in the app's `pubspec.yaml`, and under the names of the
/// device's own fonts [systemFont], or the Roboto that comes with Flutter. Does
/// nothing the second time.
Future<void> loadAppFonts({String? systemFont}) async {
  if (_loadedFor.contains(systemFont)) return;

  // Not from the cache: what one test put there never arrives in the next one's fake time.
  final String text = await rootBundle.loadString('FontManifest.json', cache: false);
  final manifest = jsonDecode(text) as List<Object?>;
  final Map<String, List<String>> families = {
    for (final entry in manifest.cast<Map<String, Object?>>())
      entry['family']! as String: [
        for (final font in (entry['fonts']! as List<Object?>).cast<Map<String, Object?>>())
          font['asset']! as String,
      ],
  };
  for (final MapEntry(key: family, value: assets) in families.entries) {
    await _load(family, assets.map(rootBundle.load));
  }

  final List<String>? assets = families[systemFont];
  if (systemFont != null && assets == null) {
    throw StateError(
      'GoldenFlowsConfig.systemFont is "$systemFont", which is not a font family in pubspec.yaml. '
      'It has: ${families.keys.join(', ')}. Leave systemFont out to use Roboto.',
    );
  }
  final Iterable<Future<ByteData>> Function() fonts = assets == null
      ? flutterRoboto
      : () => assets.map(rootBundle.load);
  for (final family in _deviceFonts.where((family) => !families.containsKey(family))) {
    await _load(family, fonts());
  }
  _loadedFor.add(systemFont);
}

final RegExp _roboto = RegExp(r'^Roboto-\w+\.ttf$');

/// The Roboto that every Flutter has in its cache, for its own tools. It is
/// found from [tester], the program that runs the tests:
/// `cache/artifacts/engine/<platform>/flutter_tester`.
Iterable<Future<ByteData>> flutterRoboto({String? tester}) {
  final Directory artifacts = File(tester ?? Platform.resolvedExecutable).parent.parent.parent;
  final Directory folder = Directory('${artifacts.path}/material_fonts');
  final List<File> files = [
    if (folder.existsSync())
      for (final File file in folder.listSync().whereType<File>())
        if (_roboto.hasMatch(file.uri.pathSegments.last)) file,
  ]..sort((a, b) => a.path.compareTo(b.path));
  if (files.isEmpty) {
    throw StateError(
      'The fonts that come with Flutter are not in ${folder.path}, so text would be drawn as blocks. '
      'Run "flutter precache --universal --force", or name a font of your pubspec.yaml in '
      'GoldenFlowsConfig.systemFont.',
    );
  }
  // Read at once: a file that is read in the test's fake time never ends.
  return [for (final file in files) Future.value(ByteData.sublistView(file.readAsBytesSync()))];
}

Future<void> _load(String family, Iterable<Future<ByteData>> fonts) {
  final FontLoader loader = FontLoader(family);
  fonts.forEach(loader.addFont);
  return loader.load();
}
