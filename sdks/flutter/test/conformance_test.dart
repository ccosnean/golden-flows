// Runs the recording samples every SDK has to reproduce (spec/conformance/recording).
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';
import 'package:golden_flows/src/flow_test.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/output.dart';

double _number(Object? value) => (value! as num).toDouble();

typedef Json = Map<String, Object?>;

final class _Kept extends FlowOutput {
  FlowDocument? flow;
  Map<String, Uint8List> pictures = {};

  @override
  bool get takesPictures => true;

  @override
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures) async {
    this.flow = flow;
    this.pictures = pictures;
  }
}

void main() {
  final List<File> samples = Directory(
    '../../spec/conformance/recording',
  ).listSync().whereType<File>().toList()..sort((a, b) => a.path.compareTo(b.path));

  test('there are samples', () => expect(samples, isNotEmpty));

  for (final file in samples) {
    final sample = jsonDecode(file.readAsStringSync()) as Json;
    final String name = file.uri.pathSegments.last;

    testWidgets('$name: ${sample['description']}', (tester) async {
      final flow = sample['flow']! as Json;
      final variant = sample['variant']! as Json;
      final expected = sample['expected']! as Json;
      final _Kept output = _Kept();
      final GoldenFlowsConfig config = GoldenFlowsConfig(
        size: Size(_number(variant['width']), _number(variant['height'])),
        density: _number(variant['density']),
      );

      Future<void> run() => runFlow(
        tester,
        FlowDeclaration(
          feature: flow['feature']! as String,
          name: flow['name']! as String,
          title: flow['title']! as String,
          kind: FlowKind.values.byName(flow['kind']! as String),
          flags: (flow['flags'] as Json? ?? const {}).cast(),
          tags: (flow['tags'] as List<Object?>? ?? const []).cast(),
          outcome: flow['outcome'] as String?,
        ),
        (tester, recorder) async {
          for (final command in (sample['commands']! as List<Object?>).cast<Json>()) {
            await _do(command, recorder, sample['targets']! as Json);
          }
        },
        config: config,
        variant: config.variants.values.single,
        output: output,
      );

      if (expected['error'] case final String code) {
        await expectLater(run(), throwsA(isA<FlowError>().having((e) => e.code, 'code', code)));
        expect(output.flow, isNull);
        return;
      }
      await run();
      // Through text, as the file is read: 1.0 and 1 are the same number there.
      final Object? recorded = jsonDecode(jsonEncode(output.flow!.toJson()));
      expect(recorded, expected['flow']);
      expect(output.pictures.keys, [for (final step in output.flow!.steps) step.image]);
    });
  }
}

Future<void> _do(Json command, FlowRecorder flow, Json targets) async {
  Finder at(Object? id) => find.byKey(ValueKey(id! as String));
  Finder target() => at(command['target']);
  final description = command['description'] as String?;
  switch (command['do']) {
    case 'given':
      flow.given((command['conditions']! as Json).cast());
    case 'start':
      await flow.start(_Screen(targets), entry: command['entry'] as String?);
    case 'step':
      await flow.step(
        command['name']! as String,
        note: command['note'] as String?,
        problem: command['problem'] as String?,
        masks: {
          for (final mask in (command['masks'] as List<Object?>? ?? const []).cast<Json>())
            at(mask['target']): mask['reason']! as String,
        },
      );
    case 'tap':
      await flow.tap(target(), command['label']! as String, description: description);
    case 'type':
      await flow.enterText(
        target(),
        command['value']! as String,
        into: command['into']! as String,
        description: description,
      );
    case 'action':
      final type = command['type'] as String?;
      flow.action(
        command['text']! as String,
        type: type == null ? null : FlowActionType.values.byName(type),
      );
    default:
      throw UnsupportedError('Unknown command: ${command['do']}');
  }
}

/// Boxes at the places the sample gives.
class _Screen extends StatelessWidget {
  const _Screen(this.targets);

  final Json targets;

  @override
  Widget build(BuildContext context) => MaterialApp(
    home: Scaffold(
      body: Stack(
        clipBehavior: Clip.none,
        children: [
          for (final MapEntry(key: id, value: place) in targets.cast<String, Json>().entries)
            Positioned(
              left: _number(place['x']),
              top: _number(place['y']),
              width: _number(place['width']),
              height: _number(place['height']),
              child: id == 'field'
                  ? TextField(key: ValueKey(id), expands: true, maxLines: null)
                  : GestureDetector(
                      key: ValueKey(id),
                      onTap: () {},
                      child: const ColoredBox(color: Colors.teal),
                    ),
            ),
        ],
      ),
    ),
  );
}
