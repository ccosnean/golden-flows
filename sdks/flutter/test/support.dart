import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/golden_flows.dart';
import 'package:golden_flows/src/flow_test.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/output.dart';

const FlowDeclaration signIn = FlowDeclaration(
  feature: 'account',
  name: 'sign_in',
  title: 'Sign in',
  kind: FlowKind.happy,
  source: 'test/flows/account/sign_in_flow_test.dart',
);

/// A folder that is gone after the test.
Directory temporaryFolder() {
  final Directory folder = Directory.systemTemp.createTempSync('golden_flows');
  addTearDown(() => folder.deleteSync(recursive: true));
  return folder;
}

/// Names of the files in [folder], in order.
List<String> filesIn(Directory folder) => [
  for (final file in folder.listSync(recursive: true).whereType<File>())
    file.path.substring(folder.path.length + 1),
]..sort();

/// Runs a flow of [steps] screens, each a colour with its number.
Future<void> record(
  WidgetTester tester,
  FlowOutput output, {
  FlowDeclaration declaration = signIn,
  GoldenFlowsConfig config = const GoldenFlowsConfig(),
  String? variant,
  int steps = 2,
  Color color = Colors.teal,
}) => runFlow(
  tester,
  declaration,
  (tester, flow) async {
    await flow.start(Counter(color: color), entry: 'Open the app');
    await flow.step('screen_1');
    for (int step = 2; step <= steps; step++) {
      await flow.tap(find.byType(GestureDetector), 'Next');
      await flow.step('screen_$step');
    }
  },
  config: config,
  variant: config.variants[variant ?? FlowVariant.defaultName]!,
  output: output,
);

class Counter extends StatefulWidget {
  const Counter({super.key, required this.color});

  final Color color;

  @override
  State<Counter> createState() => _CounterState();
}

class _CounterState extends State<Counter> {
  int _count = 1;

  @override
  Widget build(BuildContext context) => Directionality(
    textDirection: TextDirection.ltr,
    child: ColoredBox(
      color: widget.color,
      child: Center(
        child: GestureDetector(
          onTap: () => setState(() => _count++),
          child: SizedBox(width: 100, height: 50, child: Text('$_count')),
        ),
      ),
    ),
  );
}

Matcher failsWith(String code) => throwsA(isA<FlowError>().having((e) => e.code, 'code', code));

/// Runs a flow that is written wrong: it ends with an action.
Future<void> recordFailing(WidgetTester tester, FlowOutput output) => runFlow(
  tester,
  signIn,
  (tester, flow) async {
    await flow.start(const Counter(color: Colors.teal));
    await flow.step('screen_1');
    await flow.tap(find.byType(GestureDetector), 'Next');
  },
  config: const GoldenFlowsConfig(),
  variant: const GoldenFlowsConfig().variants.values.single,
  output: output,
);
