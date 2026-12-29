import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:goldenflows/src/config.dart';
import 'package:goldenflows/src/flow_error.dart';
import 'package:goldenflows/src/model.dart';
import 'package:goldenflows/src/output.dart';
import 'package:goldenflows/src/recorder.dart';
import 'package:goldenflows/src/variants.dart';

/// Set to a folder, it makes every flow write its recording there. The CLI and
/// CI use it.
const String recordingFolderVariable = 'GOLDENFLOWS_OUT';

/// Set to addresses with a comma between them, only those flows run: a `*`
/// stands for any text, as in `checkout/*`. The CLI uses it to check a few.
const String onlyFlowsVariable = 'GOLDENFLOWS_ONLY';

/// Workflows from before 0.3 write these names with an underscore more.
String? _setting(String name) =>
    Platform.environment[name] ??
    Platform.environment[name.replaceFirst('GOLDENFLOWS', 'GOLDEN_FLOWS')];

final RegExp _tag = RegExp(r'^[a-z0-9]+(-[a-z0-9]+)*$');
final RegExp _address = RegExp(r'^[a-z0-9_]+/[a-z0-9_]+$');
final RegExp _webAddress = RegExp('^https?://');
final Set<String> _declared = {};

/// A user journey, recorded screen by screen with made-up data.
///
/// [name] is lowercase snake_case and unique within its [feature], which is the
/// folder the test is in unless given. [title] is what the journey is, as a
/// person would say it.
///
/// [flags] are the feature flags it is recorded with, only those it varies on.
/// [tags] are lowercase-kebab words to filter by. [outcome] says how the
/// journey ends for the user when the last screen doesn't. [renamedFrom] are
/// addresses (`feature/name`) the flow had before, so it keeps their history.
/// [only] limits it to some options of an axis: `{'screen': {'tablet'}}`.
void flowTest(
  String name,
  Future<void> Function(WidgetTester tester, FlowRecorder flow) body, {
  required String title,
  required FlowKind kind,
  String? feature,
  Map<String, Object> flags = const {},
  List<String> tags = const [],
  List<String> owners = const [],
  List<FlowLink> links = const [],
  List<String> renamedFrom = const [],
  Map<String, String> meta = const {},
  String? outcome,
  Map<String, Set<String>> only = const {},
}) {
  final GoldenFlowsConfig config = GoldenFlows.config;
  final File source = _callingTest(StackTrace.current);
  final FlowDeclaration declaration = FlowDeclaration(
    feature: feature ?? source.parent.uri.pathSegments.lastWhere((segment) => segment.isNotEmpty),
    name: name,
    title: title,
    kind: kind,
    flags: flags,
    tags: tags,
    owners: owners,
    links: links,
    renamedFrom: renamedFrom,
    meta: meta,
    outcome: outcome,
    source: _relative(source),
  );
  checkDeclaration(declaration, config, only);
  if (!_declared.add(declaration.id)) {
    throw FlowError(
      'duplicate_flow',
      '${declaration.id} is declared twice. Give one another name.',
    );
  }

  final FlowOutput output = switch ((_setting(recordingFolderVariable), config.committed)) {
    (final String folder, _) when folder.isNotEmpty => RecordingFolder(Directory(folder), config),
    (_, final CommittedPictures committed) => CommittedFolder(
      Directory('${source.parent.path}/goldens'),
      committed,
    ),
    _ => const NoOutput(),
  };
  final bool wanted = isWanted(declaration.id, _setting(onlyFlowsVariable));
  final Map<String, FlowVariant> variants = config.variants;
  for (final FlowVariant variant in variantsFor(declaration, config, only)) {
    testWidgets(
      variants.length == 1 ? title : '$title [${variant.options.values.join(', ')}]',
      (tester) =>
          runFlow(tester, declaration, body, config: config, variant: variant, output: output),
      tags: ['flow'],
      skip: !wanted,
    );
  }
}

/// Whether the flow [id] is one of those [only] names, or it names none.
bool isWanted(String id, String? only) {
  final List<String> patterns = [
    for (final String pattern in (only ?? '').split(','))
      if (pattern.trim().isNotEmpty) pattern.trim(),
  ];
  return patterns.isEmpty ||
      patterns.any((pattern) {
        final String text = pattern.split('*').map(RegExp.escape).join('.*');
        return RegExp('^$text\$').hasMatch(id);
      });
}

/// Throws when [declaration] can't be written in the format.
void checkDeclaration(
  FlowDeclaration declaration,
  GoldenFlowsConfig config,
  Map<String, Set<String>> only,
) {
  checkName('feature', declaration.feature);
  checkName('flow', declaration.name);
  Never invalid(String what) => throw FlowError('invalid_declaration', '${declaration.id}: $what');

  if (declaration.title.trim().isEmpty) invalid('the title is empty.');
  for (final MapEntry(key: flag, :value) in declaration.flags.entries) {
    if (value is! bool && value is! String) {
      invalid('the flag $flag is ${value.runtimeType}. A flag is a bool or a String.');
    }
  }
  for (final tag in declaration.tags) {
    if (!_tag.hasMatch(tag)) {
      invalid('the tag "$tag" needs lowercase words with dashes.');
    }
  }
  if (declaration.tags.toSet().length < declaration.tags.length) {
    invalid('it has a tag twice.');
  }
  for (final link in declaration.links) {
    if (!_webAddress.hasMatch(link.url)) {
      invalid('the link "${link.url}" is not http or https.');
    }
  }
  for (final address in declaration.renamedFrom) {
    if (!_address.hasMatch(address) || address == declaration.id) {
      invalid('renamedFrom "$address" is not an address it had before (feature/name).');
    }
  }
  checkOptions(config.axes, only, invalid);
}

/// The variants a flow is recorded in, given what it is limited to.
List<FlowVariant> variantsFor(
  FlowDeclaration declaration,
  GoldenFlowsConfig config,
  Map<String, Set<String>> only,
) {
  final List<FlowVariant> found = [
    for (final variant in config.variants.values)
      if (only.entries.every((one) => one.value.contains(variant.options[one.key]))) variant,
  ];
  if (found.isEmpty) {
    throw FlowError(
      'invalid_declaration',
      '${declaration.id}: only $only leaves no variant, so it would never run.',
    );
  }
  return found;
}

/// Runs a flow once and hands what it records to [output].
Future<void> runFlow(
  WidgetTester tester,
  FlowDeclaration declaration,
  Future<void> Function(WidgetTester tester, FlowRecorder flow) body, {
  required GoldenFlowsConfig config,
  required FlowVariant variant,
  required FlowOutput output,
}) async {
  final bool shadowsBefore = debugDisableShadows;
  // A blinking cursor would be in a picture or not depending on timing.
  EditableText.debugDeterministicCursor = true;
  debugDisableShadows = !config.shadows;
  try {
    await config.beforeFlow?.call(tester);
    final FlowRecorder flow = FlowRecorder(
      tester,
      declaration,
      config,
      variant,
      takesPictures: output.takesPictures,
    );
    await body(tester, flow);
    final FlowDocument document = flow.finish();
    await flow.removeApp();
    await config.afterFlow?.call(tester);
    // An error inside the app (in a tap, in a layout) fails the test only once
    // the body is over. Such a flow must not look recorded.
    if (tester.takeException() case final Object error) {
      throw FlowError('app_error', 'The app failed during ${declaration.id}: $error');
    }
    await output.save(document, flow.pictures);
  } finally {
    // Flutter checks these at the end of the test, before any tearDown.
    EditableText.debugDeterministicCursor = false;
    debugDisableShadows = shadowsBefore;
  }
}

final RegExp _testFrame = RegExp(r'\(?(file://\S+_test\.dart)[:)]');

/// The test file that called `flowTest`, from the stack.
File _callingTest(StackTrace stack) {
  final RegExpMatch? frame = _testFrame.firstMatch(stack.toString());
  if (frame == null) {
    throw const FlowError(
      'no_test_file',
      'flowTest must be called from a file that ends in _test.dart.',
    );
  }
  return File.fromUri(Uri.parse(frame[1]!));
}

/// [file] relative to the package, where `flutter test` runs.
String _relative(File file) {
  final String root = '${Directory.current.path}/';
  return file.path.startsWith(root) ? file.path.substring(root.length) : file.path;
}
