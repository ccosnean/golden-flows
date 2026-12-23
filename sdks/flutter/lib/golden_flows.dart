/// Records user journeys as pictures inside `flutter test`, in the Golden
/// Flows format.
///
/// ```dart
/// flowTest('sign_in', title: 'Sign in', kind: FlowKind.happy,
///     (tester, flow) async {
///   await flow.start(const MyApp(), entry: 'Open the app');
///   await flow.step('welcome');
///   await flow.tap(find.text('Sign in'), 'Sign in');
///   await flow.step('home');
/// });
/// ```
library;

export 'package:golden_flows/src/config.dart';
export 'package:golden_flows/src/flow_error.dart';
export 'package:golden_flows/src/flow_test.dart' show flowTest;
export 'package:golden_flows/src/model.dart' show FlowActionType, FlowKind, FlowLink;
export 'package:golden_flows/src/recorder.dart' show FlowRecorder;
export 'package:golden_flows/src/variants.dart' show FlowAxis, FlowOption, FlowVariant;
export 'package:golden_flows/src/version.dart';
