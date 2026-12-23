import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';
import 'package:golden_flows/src/flow_test.dart';

import 'support.dart';

const FlowAxis screen = FlowAxis('screen', [
  FlowOption('phone', size: Size(393, 852)),
  FlowOption('tablet', size: Size(834, 1194)),
]);
const FlowAxis theme = FlowAxis('theme', [
  FlowOption('light', brightness: Brightness.light),
  FlowOption('dark', brightness: Brightness.dark),
]);
const FlowAxis text = FlowAxis('text-size', [FlowOption('normal'), FlowOption('large')]);

void main() {
  tearDown(() => GoldenFlows.configure(const GoldenFlowsConfig()));

  test('a project without axes has one variant', () {
    final FlowVariant only = const GoldenFlowsConfig().variants.values.single;
    expect((only.name, only.size), ('default', const Size(393, 852)));
    expect(only.options, isEmpty);
  });

  test('every combination is a variant, with what its options set', () {
    final Map<String, FlowVariant> variants = const GoldenFlowsConfig(
      density: 2,
      axes: [screen, theme],
    ).variants;
    expect(variants.keys, ['default', 'dark', 'tablet', 'tablet-dark']);
    final FlowVariant last = variants['tablet-dark']!;
    expect((last.size, last.density), (const Size(834, 1194), 2));
    expect(last.brightness, Brightness.dark);
    expect(last.options, {'screen': 'tablet', 'theme': 'dark'});
  });

  test('another axis leaves the names there were, so histories go on', () {
    Iterable<String> names(List<FlowAxis> axes) => GoldenFlowsConfig(axes: axes).variants.keys;
    expect(names([screen, theme, text]), containsAll(names([theme])));
    expect(names([text, screen, theme]), containsAll(names([screen, theme])));
  });

  test('skip leaves out every combination it matches', () {
    Iterable<String> names(List<Map<String, String>> skip) =>
        GoldenFlowsConfig(axes: const [screen, theme, text], skip: skip).variants.keys;
    expect(names(const []), hasLength(8));
    expect(
      names([
        {'screen': 'tablet', 'theme': 'dark'},
      ]),
      hasLength(6),
    );
    expect(
      names([
        {'text-size': 'large'},
      ]),
      ['default', 'dark', 'tablet', 'tablet-dark'],
    );
  });

  test('a flow can be limited to some options', () {
    List<String> names(Map<String, Set<String>> only) => [
      for (final variant in variantsFor(
        signIn,
        const GoldenFlowsConfig(
          axes: [screen, theme],
          skip: [
            {'screen': 'tablet', 'theme': 'dark'},
          ],
        ),
        only,
      ))
        variant.name,
    ];
    expect(names({}), ['default', 'dark', 'tablet']);
    expect(
      names({
        'theme': {'dark'},
      }),
      ['dark'],
    );
    expect(
      () => names({
        'screen': {'tablet'},
        'theme': {'dark'},
      }),
      failsWith('invalid_declaration'),
    );
  });

  test('axes that contradict each other are refused, and say why', () {
    const Map<String, GoldenFlowsConfig> wrong = {
      'needs lowercase words': GoldenFlowsConfig(axes: [FlowAxis('Screen', [])]),
      'has no options': GoldenFlowsConfig(axes: [FlowAxis('screen', [])]),
      'the axis "theme" is there twice': GoldenFlowsConfig(axes: [theme, theme]),
      'both set the size': GoldenFlowsConfig(
        axes: [
          screen,
          FlowAxis('window', [FlowOption('small', size: Size(1, 1))]),
        ],
      ),
      '"phone" sets size, "watch" sets nothing': GoldenFlowsConfig(
        axes: [
          FlowAxis('screen', [FlowOption('phone', size: Size(1, 1)), FlowOption('watch')]),
        ],
      ),
      'the option "dark" of "theme" is there twice': GoldenFlowsConfig(
        axes: [
          FlowAxis('theme', [FlowOption('dark'), FlowOption('dark')]),
        ],
      ),
      'two variants would be called "large"': GoldenFlowsConfig(
        axes: [
          text,
          FlowAxis('icons', [FlowOption('small'), FlowOption('large')]),
        ],
      ),
      '"font" is not one of the axes: theme': GoldenFlowsConfig(
        axes: [theme],
        skip: [
          {'font': 'serif'},
        ],
      ),
      '"blue" is not an option of "theme": light, dark': GoldenFlowsConfig(
        axes: [theme],
        skip: [
          {'theme': 'blue'},
        ],
      ),
      'which is the default': GoldenFlowsConfig(
        axes: [theme],
        skip: [
          {'theme': 'light'},
        ],
      ),
    };
    for (final MapEntry(key: reason, value: config) in wrong.entries) {
      expect(
        () => GoldenFlows.configure(config),
        throwsA(
          isA<FlowError>()
              .having((error) => error.code, 'code', 'invalid_config')
              .having((error) => error.toString(), 'message', contains(reason)),
        ),
      );
    }
  });
}
