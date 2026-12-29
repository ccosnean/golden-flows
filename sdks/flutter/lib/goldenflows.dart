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

export 'package:goldenflows/src/config.dart';
export 'package:goldenflows/src/flow_error.dart';
export 'package:goldenflows/src/flow_test.dart' show flowTest;
export 'package:goldenflows/src/model.dart' show FlowActionType, FlowKind, FlowLink;
export 'package:goldenflows/src/recorder.dart' show FlowRecorder;
export 'package:goldenflows/src/variants.dart' show FlowAxis, FlowOption, FlowVariant;
export 'package:goldenflows/src/version.dart';
