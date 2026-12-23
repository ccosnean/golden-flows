import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';
import 'package:golden_flows/src/flow_test.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/output.dart';
import 'package:golden_flows/src/readme.dart';

import 'support.dart';

final class _Pictures extends FlowOutput {
  final Map<String, Uint8List> pictures = {};
  FlowDocument? flow;

  @override
  bool get takesPictures => true;

  @override
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures) async {
    this.flow = flow;
    this.pictures.addAll(pictures);
  }
}

const List<FlowAxis> screens = [
  FlowAxis('screen', [
    FlowOption('phone', size: Size(393, 852)),
    FlowOption('tablet', size: Size(834, 1194)),
  ]),
];

void main() {
  test('the version is the one in pubspec.yaml', () {
    final String pubspec = File('pubspec.yaml').readAsStringSync();
    expect(pubspec, contains('version: $goldenFlowsVersion\n'));
  });

  test('records only the flows that are asked for', () {
    expect(isWanted('checkout/pay', null), isTrue);
    expect(isWanted('checkout/pay', ''), isTrue);
    expect(isWanted('checkout/pay', 'account/*, checkout/*'), isTrue);
    expect(isWanted('checkout/pay', 'checkout/pay_later'), isFalse);
    expect(isWanted('checkout/pay_later', 'checkout/pay'), isFalse);
    expect(isWanted('checkout/pay_later', '*later'), isTrue);
  });

  testWidgets('covers what a mask finds, and nothing else', (tester) async {
    Future<ui.Image> recorded(Map<Finder, String> masks) async {
      final _Pictures output = _Pictures();
      const GoldenFlowsConfig config = GoldenFlowsConfig(size: Size(200, 400));
      await runFlow(
        tester,
        signIn,
        (tester, flow) async {
          await flow.start(const Counter(color: Colors.teal));
          await flow.step('screen', masks: masks);
        },
        config: config,
        variant: config.variants.values.single,
        output: output,
      );
      return (await tester.runAsync(() => decodeImageFromList(output.pictures['01_screen.png']!)))!;
    }

    final ui.Image image = await recorded({find.byType(SizedBox).first: 'The count'});
    final ByteData pixels = (await tester.runAsync<ByteData?>(image.toByteData))!;
    int at(int x, int y) => pixels.getUint32((y * image.width + x) * 4);
    // The box is 100 by 50, in the middle.
    expect(at(100, 200), 0x9AA0A6FF);
    expect(at(51, 176), 0x9AA0A6FF);
    expect(at(40, 200), isNot(0x9AA0A6FF));
    expect(at(100, 160), isNot(0x9AA0A6FF));
    await expectLater(
      recorded({find.byType(SizedBox).first: ' '}),
      failsWith('mask_without_reason'),
    );
  });

  testWidgets('records at the size, density, theme and language of the variant', (tester) async {
    const GoldenFlowsConfig config = GoldenFlowsConfig(
      axes: [
        FlowAxis('device', [
          FlowOption(
            'phone',
            size: Size(200, 400),
            density: 2,
            brightness: Brightness.dark,
            locale: Locale('ar'),
          ),
        ]),
      ],
    );
    final _Pictures output = _Pictures();
    late MediaQueryData media;

    await runFlow(
      tester,
      signIn,
      (tester, flow) async {
        await flow.start(
          Builder(
            builder: (context) {
              media = MediaQuery.of(context);
              return const ColoredBox(color: Colors.teal);
            },
          ),
        );
        await flow.step('screen');
        expect(tester.platformDispatcher.locale, const Locale('ar'));
      },
      config: config,
      variant: config.variants.values.single,
      output: output,
    );

    expect(media.size, const Size(200, 400));
    expect(media.platformBrightness, Brightness.dark);
    final ui.Image image = (await tester.runAsync(() async {
      final ui.Codec codec = await ui.instantiateImageCodec(output.pictures.values.single);
      return (await codec.getNextFrame()).image;
    }))!;
    expect((image.width, image.height), (400, 800));
  });

  testWidgets('runs the hooks around the flow, in order', (tester) async {
    final List<String> calls = [];
    final GoldenFlowsConfig config = GoldenFlowsConfig(
      beforeFlow: (_) => calls.add('before'),
      afterFlow: (_) => calls.add('after, app is gone: ${find.byType(Counter).evaluate().isEmpty}'),
      preload: () {
        calls.add('preload');
        return const [];
      },
      wrap: (app, variant) {
        calls.add('wrap for ${variant.name}');
        return KeyedSubtree(key: const ValueKey('wrapped'), child: app);
      },
    );

    await record(tester, const NoOutput(), config: config);

    expect(calls, ['before', 'wrap for default', 'preload', 'after, app is gone: true']);
  });

  testWidgets('records the same journey as the same picture twice', (tester) async {
    final _Pictures first = _Pictures();
    final _Pictures second = _Pictures();
    await record(tester, first);
    await record(tester, second);
    expect(second.pictures, first.pictures);
  });

  testWidgets('a target that is off the screen has no hotspot', (tester) async {
    expect(FlowArea.of(const Rect.fromLTWH(0, 900, 10, 10), const Size(400, 800)), isNull);
    expect(FlowArea.of(const Rect.fromLTWH(0, 0, 0.001, 10), const Size(400, 800)), isNull);
  });

  testWidgets('an app that never stops moving can be recorded', (tester) async {
    await runFlow(
      tester,
      signIn,
      (tester, flow) async {
        await flow.start(const MaterialApp(home: CircularProgressIndicator()), settle: false);
        await flow.step('loading', settle: false);
      },
      config: const GoldenFlowsConfig(),
      variant: const GoldenFlowsConfig().variants.values.single,
      output: const NoOutput(),
    );
  });

  testWidgets('start twice, or an empty condition, is refused', (tester) async {
    Future<void> run(Future<void> Function(FlowRecorder flow) body) => runFlow(
      tester,
      signIn,
      (tester, flow) => body(flow),
      config: const GoldenFlowsConfig(),
      variant: const GoldenFlowsConfig().variants.values.single,
      output: const NoOutput(),
    );
    await expectLater(
      run((flow) async {
        await flow.start(const SizedBox());
        await flow.start(const SizedBox());
      }),
      failsWith('already_started'),
    );
    await expectLater(
      run((flow) async => flow.given({'account': ' '})),
      failsWith('invalid_condition'),
    );
    await expectLater(
      run((flow) async => flow.given({'Face ID': 'off'})),
      failsWith('invalid_name'),
    );
  });

  group('checkDeclaration', () {
    FlowDeclaration declared({
      String name = 'sign_in',
      String title = 'Sign in',
      Map<String, Object> flags = const {},
      List<String> tags = const [],
      List<FlowLink> links = const [],
      List<String> renamedFrom = const [],
    }) => FlowDeclaration(
      feature: 'account',
      name: name,
      title: title,
      kind: FlowKind.happy,
      flags: flags,
      tags: tags,
      links: links,
      renamedFrom: renamedFrom,
    );
    void check(FlowDeclaration declaration, [Map<String, Set<String>> only = const {}]) =>
        checkDeclaration(declaration, const GoldenFlowsConfig(axes: screens), only);

    test('accepts what the format can hold', () {
      check(
        declared(
          flags: {'a': true, 'b': 'compact'},
          tags: ['trusted-device'],
          links: [const FlowLink('Ticket', 'https://example.com/1')],
          renamedFrom: ['account/login'],
        ),
        {
          'screen': {'tablet'},
        },
      );
    });

    test('refuses what it can not', () {
      expect(() => check(declared(name: 'Sign in')), failsWith('invalid_name'));
      for (final FlowDeclaration wrong in [
        declared(title: ' '),
        declared(flags: {'limit': 3}),
        declared(tags: ['Trusted Device']),
        declared(tags: ['pin', 'pin']),
        declared(links: [const FlowLink('x', 'javascript:alert(1)')]),
        declared(renamedFrom: ['account/sign_in']),
        declared(renamedFrom: ['login']),
      ]) {
        expect(() => check(wrong), failsWith('invalid_declaration'));
      }
      for (final Map<String, Set<String>> only in [
        {
          'screen': {'watch'},
        },
        {
          'theme': {'dark'},
        },
      ]) {
        expect(() => check(declared(), only), failsWith('invalid_declaration'));
      }
    });
  });

  test('the page of a flow shows everything a person needs to replay it', () {
    final FlowStepDocument form = FlowStepDocument(name: 'empty_form', image: '01_empty_form.png')
      ..action = const FlowActionDocument('Tap “Pay”');
    final String page = flowReadme(
      FlowDocument(
        declaration: const FlowDeclaration(
          feature: 'cart',
          name: 'pay',
          title: 'Pay',
          kind: FlowKind.unhappy,
          flags: {'wallet': true, 'layout': 'compact'},
          tags: ['rejected'],
          outcome: 'Nothing is charged.',
        ),
        conditions: {'card': 'declined'},
        entry: 'Cart',
        steps: [
          form,
          FlowStepDocument(
            name: 'declined',
            image: '02_declined.png',
            note: 'The cart is kept.',
            problem: 'No reason is given.',
          ),
        ],
      ),
    );
    for (final String part in [
      '# Pay\n',
      '**Kind:** unhappy · **Flags:** wallet on, layout compact · **Tags:** `rejected`',
      '**Based on:** card: declined',
      '**Start:** Cart',
      '**Outcome:** Nothing is charged.',
      '## 1. empty form\n\n<img src="01_empty_form.png" width="300">',
      '**Next:** Tap “Pay”',
      '> **Known issue:** No reason is given.',
      '> The cart is kept.',
    ]) {
      expect(page, contains(part));
    }
  });
}
