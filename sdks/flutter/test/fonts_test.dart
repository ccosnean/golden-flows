import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/src/fonts.dart';

import 'support.dart';

double _widthOf(String text, String? family) {
  final TextPainter painter = TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(fontFamily: family, fontSize: 20),
    ),
    textDirection: TextDirection.ltr,
  )..layout();
  addTearDown(painter.dispose);
  return painter.width;
}

void main() {
  testWidgets('an app without fonts of its own is drawn in letters, not in blocks', (tester) async {
    await loadAppFonts();
    for (final family in ['Roboto', '.SF Pro Text', 'CupertinoSystemText', 'Segoe UI']) {
      // Every block is as wide as the next one.
      expect(_widthOf('iiii', family), lessThan(_widthOf('WWWW', family) / 2), reason: family);
    }
  });

  testWidgets('a font that the app does not have is named, to every flow', (tester) async {
    for (int flow = 0; flow < 2; flow++) {
      await expectLater(
        loadAppFonts(systemFont: 'Missing'),
        throwsA(isA<StateError>().having((e) => e.message, 'message', contains('"Missing"'))),
      );
    }
  });

  test('a Flutter without its fonts says how to get them', () {
    final Directory folder = temporaryFolder();
    expect(
      () => flutterRoboto(tester: '${folder.path}/artifacts/engine/linux-x64/flutter_tester'),
      throwsA(isA<StateError>().having((e) => e.message, 'message', contains('flutter precache'))),
    );
  });
}
