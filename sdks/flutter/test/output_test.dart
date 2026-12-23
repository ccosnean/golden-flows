import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';
import 'package:golden_flows/src/flow_test.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/output.dart';

import 'support.dart';

const GoldenFlowsConfig twoVariants = GoldenFlowsConfig(
  density: 2,
  axes: [
    FlowAxis('screen', [
      FlowOption('phone', size: Size(300, 600)),
      FlowOption('tablet', title: 'Large tablet', size: Size(600, 800)),
    ]),
    FlowAxis('language', [
      FlowOption('english', locale: Locale('en')),
      FlowOption('arabic', locale: Locale('ar', 'AE')),
    ]),
  ],
  skip: [
    {'screen': 'phone', 'language': 'arabic'},
    {'screen': 'tablet', 'language': 'english'},
  ],
);

Map<String, Object?> readJson(String path) =>
    jsonDecode(File(path).readAsStringSync()) as Map<String, Object?>;

void main() {
  group('RecordingFolder', () {
    testWidgets('writes the bundle, and each flow in a folder of its own', (tester) async {
      final Directory folder = temporaryFolder();
      final RecordingFolder output = RecordingFolder(folder, twoVariants);

      await record(tester, output, config: twoVariants);
      await record(tester, output, config: twoVariants, variant: 'tablet-arabic');

      expect(filesIn(folder), [
        'account/sign_in/01_screen_1.png',
        'account/sign_in/02_screen_2.png',
        'account/sign_in/flow.json',
        'account/sign_in/tablet-arabic/01_screen_1.png',
        'account/sign_in/tablet-arabic/02_screen_2.png',
        'account/sign_in/tablet-arabic/flow.json',
        'bundle.json',
      ]);
      expect(
        readJson('${folder.path}/account/sign_in/flow.json').containsKey('variant'),
        isFalse,
        reason: 'the default variant is not named',
      );
      expect(
        readJson('${folder.path}/account/sign_in/tablet-arabic/flow.json')['variant'],
        'tablet-arabic',
      );
      final Map<String, Object?> bundle = readJson('${folder.path}/bundle.json');
      expect(bundle['defaultVariant'], 'default');
      expect((bundle['axes']! as List<Object?>).first, {
        'id': 'screen',
        'options': [
          {'id': 'phone', 'width': 300, 'height': 600},
          {'id': 'tablet', 'title': 'Large tablet', 'width': 600, 'height': 800},
        ],
      });
      expect(bundle['variants'], {
        'default': {
          'width': 300,
          'height': 600,
          'density': 2,
          'locale': 'en',
          'options': {'screen': 'phone', 'language': 'english'},
        },
        'tablet-arabic': {
          'width': 600,
          'height': 800,
          'density': 2,
          'locale': 'ar-AE',
          'options': {'screen': 'tablet', 'language': 'arabic'},
        },
      });
    });

    testWidgets('removes the pictures of steps that are gone', (tester) async {
      final Directory folder = temporaryFolder();
      const GoldenFlowsConfig config = GoldenFlowsConfig();
      await record(tester, RecordingFolder(folder, config), steps: 3);
      final File notOurs = File('${folder.path}/account/sign_in/notes.png')..writeAsStringSync('');

      await record(tester, RecordingFolder(folder, config), steps: 1);

      expect(filesIn(folder), [
        'account/sign_in/01_screen_1.png',
        'account/sign_in/flow.json',
        'account/sign_in/notes.png',
        'bundle.json',
      ]);
      expect(notOurs.existsSync(), isTrue);
    });

    testWidgets('refuses two tests that record the same flow', (tester) async {
      final Directory folder = temporaryFolder();
      const GoldenFlowsConfig config = GoldenFlowsConfig();
      await record(tester, RecordingFolder(folder, config));

      const FlowDeclaration other = FlowDeclaration(
        feature: 'account',
        name: 'sign_in',
        title: 'Another',
        kind: FlowKind.happy,
        source: 'test/flows/account/other_flow_test.dart',
      );
      await expectLater(
        record(tester, RecordingFolder(folder, config), declaration: other),
        failsWith('duplicate_flow'),
      );
    });

    testWidgets('refuses to mix recordings of two setups', (tester) async {
      final Directory folder = temporaryFolder();
      await record(tester, RecordingFolder(folder, const GoldenFlowsConfig()));

      await expectLater(
        record(tester, RecordingFolder(folder, twoVariants), config: twoVariants),
        failsWith('mixed_recording'),
      );
    });

    testWidgets('writes nothing for a flow that fails', (tester) async {
      final Directory folder = temporaryFolder();

      await expectLater(
        record(tester, RecordingFolder(folder, const GoldenFlowsConfig()), steps: 0).then((_) {
          throw StateError('a failure in the test itself');
        }),
        throwsStateError,
      );
      await expectLater(
        recordFailing(
          tester,
          RecordingFolder(Directory('${folder.path}/new'), const GoldenFlowsConfig()),
        ),
        failsWith('action_after_last_step'),
      );
      expect(Directory('${folder.path}/new').existsSync(), isFalse);
    });
  });

  testWidgets('a flow whose app fails is not recorded', (tester) async {
    final Directory folder = Directory('${temporaryFolder().path}/new');
    await expectLater(
      runFlow(
        tester,
        signIn,
        (tester, flow) async {
          await flow.start(const Counter(color: Colors.teal));
          await flow.step('screen_1');
          await flow.tap(find.byType(GestureDetector), 'Next');
          // What Flutter does with an error thrown in a tap.
          FlutterError.reportError(const FlutterErrorDetails(exception: 'broken', silent: true));
          await flow.step('screen_2');
        },
        config: const GoldenFlowsConfig(),
        variant: const GoldenFlowsConfig().variants.values.single,
        output: RecordingFolder(folder, const GoldenFlowsConfig()),
      ),
      failsWith('app_error'),
    );
    expect(folder.existsSync(), isFalse);
  });

  group('CommittedFolder', () {
    const CommittedPictures onThisComputer = CommittedPictures(compareOn: 'here');

    CommittedFolder folderAt(Directory goldens, {bool update = false, String on = 'here'}) =>
        CommittedFolder(goldens, onThisComputer, operatingSystem: on, update: update);

    testWidgets('passes when nothing changed', (tester) async {
      final Directory goldens = temporaryFolder();
      await record(tester, folderAt(goldens, update: true));
      expect(filesIn(goldens), [
        'sign_in/01_screen_1.png',
        'sign_in/02_screen_2.png',
        'sign_in/README.md',
        'sign_in/flow.json',
      ]);

      await record(tester, folderAt(goldens));
    });

    testWidgets('fails when a picture changed', (tester) async {
      final Directory goldens = temporaryFolder();
      await record(tester, folderAt(goldens, update: true));

      await expectLater(
        record(tester, folderAt(goldens), color: Colors.red),
        throwsA(isA<TestFailure>()),
      );
    });

    testWidgets('fails on every computer when a step changed', (tester) async {
      final Directory goldens = temporaryFolder();
      await record(tester, folderAt(goldens, update: true));

      await expectLater(
        record(tester, folderAt(goldens, on: 'elsewhere'), steps: 3),
        failsWith('out_of_date'),
      );
    });

    testWidgets('ignores pictures and hotspots on another computer', (tester) async {
      final Directory goldens = temporaryFolder();
      await record(tester, folderAt(goldens, update: true));
      final File flow = File('${goldens.path}/sign_in/flow.json');
      final String moved = flow.readAsStringSync().replaceFirst(RegExp('"y": [0-9.]+'), '"y": 0.4');
      flow.writeAsStringSync(moved);

      await record(tester, folderAt(goldens, on: 'elsewhere'), color: Colors.red);
      await expectLater(record(tester, folderAt(goldens)), failsWith('out_of_date'));
    });

    testWidgets('says so when nothing is committed yet', (tester) async {
      await expectLater(
        record(tester, folderAt(temporaryFolder(), on: 'elsewhere')),
        failsWith('out_of_date'),
      );
    });

    testWidgets('refuses to write pictures on another computer', (tester) async {
      final Directory goldens = temporaryFolder();
      await expectLater(
        record(tester, folderAt(goldens, update: true, on: 'elsewhere')),
        failsWith('wrong_computer'),
      );
      expect(filesIn(goldens), isEmpty);
    });
  });
}
