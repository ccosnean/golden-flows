/// A flow that can't be recorded as it is written. It fails the test, and
/// [message] says how to fix it.
final class FlowError implements Exception {
  /// Creates an error of the kind [code].
  const FlowError(this.code, this.message);

  /// What kind of mistake it is, the same in every SDK: `two_actions`.
  final String code;

  /// What is wrong and what to do about it.
  final String message;

  @override
  String toString() => 'FlowError($code): $message';
}
