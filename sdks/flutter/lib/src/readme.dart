import 'package:golden_flows/src/model.dart';

/// The flow as a page, for people who browse the committed folder.
String flowReadme(FlowDocument flow) {
  final FlowDeclaration declaration = flow.declaration;
  final StringBuffer page = StringBuffer()
    ..writeln('# ${declaration.title}')
    ..writeln()
    ..writeln("_Written by its test with `--update-goldens`. Don't edit it by hand._")
    ..writeln()
    ..writeln(
      [
        '**Kind:** ${declaration.kind.name}',
        if (declaration.flags.isNotEmpty) '**Flags:** ${_flags(declaration.flags)}',
        if (declaration.tags.isNotEmpty)
          '**Tags:** ${declaration.tags.map((tag) => '`$tag`').join(' ')}',
      ].join(' · '),
    )
    ..writeln();
  void paragraph(String label, String? text) {
    if (text == null || text.isEmpty) return;
    page
      ..writeln('**$label:** $text')
      ..writeln();
  }

  paragraph(
    'Based on',
    [
      for (final MapEntry(:key, :value) in flow.conditions.entries) '${_words(key)}: $value',
    ].join(' · '),
  );
  paragraph('Start', flow.entry);
  paragraph('Outcome', declaration.outcome);
  for (final (int index, FlowStepDocument step) in flow.steps.indexed) {
    page
      ..writeln('## ${index + 1}. ${_words(step.name)}')
      ..writeln()
      ..writeln('<img src="${step.image}" width="300">')
      ..writeln();
    if (step.problem case final String problem) {
      page
        ..writeln('> **Known issue:** $problem')
        ..writeln();
    }
    if (step.note case final String note) {
      page
        ..writeln('> $note')
        ..writeln();
    }
    if (step.masks.isNotEmpty) {
      page
        ..writeln('> **Covered:** ${step.masks.map((mask) => mask.reason).toSet().join(', ')}')
        ..writeln();
    }
    paragraph('Next', step.action?.text);
  }
  return page.toString();
}

String _words(String name) => name.replaceAll('_', ' ');

String _flags(Map<String, Object> flags) => [
  for (final MapEntry(:key, :value) in flags.entries)
    '$key ${switch (value) {
      true => 'on',
      false => 'off',
      _ => value,
    }}',
].join(', ');
