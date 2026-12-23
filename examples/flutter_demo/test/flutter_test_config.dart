import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:golden_flows/golden_flows.dart';

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  GoldenFlows.configure(
    const GoldenFlowsConfig(
      systemFont: 'Roboto',
      axes: [
        FlowAxis('screen', [
          FlowOption('phone', size: Size(393, 852)),
          FlowOption('small-phone', size: Size(320, 568)),
          FlowOption('tablet', size: Size(834, 1194)),
        ]),
        FlowAxis('theme', [
          FlowOption('light', brightness: Brightness.light),
          FlowOption('dark', brightness: Brightness.dark),
        ]),
      ],
      skip: [
        {'screen': 'small-phone', 'theme': 'dark'},
      ],
    ),
  );
  await testMain();
}
