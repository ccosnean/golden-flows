import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/src/config.dart';
import 'package:golden_flows/src/flow_error.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/readme.dart';
import 'package:golden_flows/src/variants.dart';
import 'package:golden_flows/src/version.dart';

/// Where a finished flow goes.
abstract base class FlowOutput {
  /// Creates an output.
  const FlowOutput();

  /// Whether the pictures are needed.
  bool get takesPictures;

  /// Writes or compares a flow that ran to its end.
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures);
}

/// The journey ran, and that is all that was asked for.
final class NoOutput extends FlowOutput {
  /// Creates the output.
  const NoOutput();

  @override
  bool get takesPictures => false;

  @override
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures) async {}
}

/// Writes everything into a new folder, for the CLI to publish:
///
/// ```text
/// bundle.json
/// <feature>/<flow>/flow.json, 01_<step>.png, …
/// <feature>/<flow>/<variant>/…    for a variant that isn't the default
/// ```
///
/// A flow is written only when it ran to its end, so the folder never holds
/// half of one.
final class RecordingFolder extends FlowOutput {
  /// Creates an output at [root], for a project configured by [config].
  RecordingFolder(this.root, this.config);

  /// The folder. It is made when the first flow is written.
  final Directory root;

  /// The project's configuration, for the bundle.
  final GoldenFlowsConfig config;

  @override
  bool get takesPictures => true;

  @override
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures) async {
    final Directory folder = Directory([root.path, flow.declaration.id, ?flow.variant].join('/'));
    final File document = File('${folder.path}/flow.json');
    _refuseAnotherFlow(document, flow);
    _writeBundle();
    folder.createSync(recursive: true);
    _removePictures(folder, except: pictures.keys.toSet());
    for (final MapEntry(key: name, value: png) in pictures.entries) {
      File('${folder.path}/$name').writeAsBytesSync(png);
    }
    // Last, so a folder with a flow.json has all of its pictures.
    document.writeAsStringSync(prettyJson(flow.toJson()));
  }

  void _refuseAnotherFlow(File document, FlowDocument flow) {
    if (!document.existsSync()) return;
    final before = jsonDecode(document.readAsStringSync()) as Map<String, Object?>;
    if (before['source'] == flow.declaration.source) return;
    throw FlowError(
      'duplicate_flow',
      '${flow.declaration.id} is recorded by ${before['source']} and by ${flow.declaration.source}. '
          'Give one another name. If the test was moved, empty ${root.path} first.',
    );
  }

  /// Test files run in processes of their own, and each writes the same bundle:
  /// under another name first, so no other process reads half of it.
  void _writeBundle() {
    final String content = prettyJson(bundleJson(config));
    final File bundle = File('${root.path}/bundle.json');
    if (bundle.existsSync()) {
      if (bundle.readAsStringSync() == content) return;
      throw FlowError(
        'mixed_recording',
        '${root.path} has flows recorded with another setup (another Flutter, computer or variant). '
            'Empty it first.',
      );
    }
    root.createSync(recursive: true);
    final File draft = File('${bundle.path}.$pid.tmp')..writeAsStringSync(content);
    draft.renameSync(bundle.path);
  }
}

/// What is true for every flow of a recording: `bundle.json`.
Map<String, Object?> bundleJson(GoldenFlowsConfig config) => {
  'schema': flowFormatVersion,
  'sdk': {'name': 'golden_flows (Flutter)', 'version': goldenFlowsVersion},
  'renderer': {
    'family': '${Platform.operatingSystem}/flutter-test',
    'versions': {
      'flutter': FlutterVersion.version ?? 'unknown',
      'dart': Platform.version.split(' ').first,
      Platform.operatingSystem: Platform.operatingSystemVersion,
    },
  },
  if (config.axes.isNotEmpty) 'axes': [for (final axis in config.axes) axis.toJson()],
  'variants': {
    for (final MapEntry(key: name, value: variant) in config.variants.entries)
      name: variant.toJson(),
  },
  'defaultVariant': FlowVariant.defaultName,
};

/// Compares a flow with what is committed next to its test, or writes it there
/// with `flutter test --update-goldens`.
final class CommittedFolder extends FlowOutput {
  /// Creates an output at [goldens], the `goldens` folder next to the test.
  CommittedFolder(this.goldens, this.settings, {String? operatingSystem, bool? update})
    : _operatingSystem = operatingSystem ?? Platform.operatingSystem,
      _update = update ?? autoUpdateGoldenFiles;

  /// The folder with a folder per flow.
  final Directory goldens;

  /// How the project commits its pictures.
  final CommittedPictures settings;

  final String _operatingSystem;
  final bool _update;

  bool get _comparesPictures => _operatingSystem == settings.compareOn;

  @override
  bool get takesPictures => _comparesPictures || _update;

  @override
  Future<void> save(FlowDocument flow, Map<String, Uint8List> pictures) async {
    final Directory folder = Directory(
      [goldens.path, flow.declaration.name, ?flow.variant].join('/'),
    );
    final Map<String, String> texts = {
      'flow.json': prettyJson(flow.toJson()),
      'README.md': flowReadme(flow),
    };
    if (_update) {
      _write(folder, texts, pictures);
    } else {
      await _compare(flow, folder, texts, pictures);
    }
  }

  void _write(Directory folder, Map<String, String> texts, Map<String, Uint8List> pictures) {
    if (!_comparesPictures) {
      throw FlowError(
        'wrong_computer',
        'The committed pictures are recorded on ${settings.compareOn}, and this is $_operatingSystem: '
            'its fonts would change every picture.',
      );
    }
    folder.createSync(recursive: true);
    _removePictures(folder, except: pictures.keys.toSet());
    for (final MapEntry(key: name, value: png) in pictures.entries) {
      File('${folder.path}/$name').writeAsBytesSync(png);
    }
    for (final MapEntry(key: name, value: text) in texts.entries) {
      File('${folder.path}/$name').writeAsStringSync(text);
    }
  }

  Future<void> _compare(
    FlowDocument flow,
    Directory folder,
    Map<String, String> texts,
    Map<String, Uint8List> pictures,
  ) async {
    for (final MapEntry(key: name, value: png) in pictures.entries) {
      await _comparePicture(File('${folder.path}/$name').absolute.uri, png);
    }
    for (final MapEntry(key: name, value: text) in texts.entries) {
      final File file = File('${folder.path}/$name');
      final String? committed = file.existsSync() ? file.readAsStringSync() : null;
      final bool places = name != 'flow.json' || _comparesPictures;
      if (committed != null &&
          (places ? committed == text : withoutHotspots(committed) == withoutHotspots(text))) {
        continue;
      }
      throw FlowError(
        'out_of_date',
        '${file.path} ${committed == null ? 'is missing' : 'is not what ${flow.declaration.id} records now'}. '
            'If the change is meant, run this test with --update-goldens on ${settings.compareOn} and commit it.',
      );
    }
  }
}

/// Fails when [png] isn't the picture at [committed]. The file is read outside
/// the test's fake time, where reading would never end.
Future<void> _comparePicture(Uri committed, Uint8List png) async {
  final String? problem = await TestWidgetsFlutterBinding.instance.runAsync<String>(() async {
    try {
      return await goldenFileComparator.compare(png, committed) ? '' : 'It does not match.';
    } on TestFailure catch (failure) {
      return failure.message ?? 'It does not match.';
    } on FlutterError catch (error) {
      return error.message;
    }
  });
  if (problem != '') fail('${committed.toFilePath()}: ${problem ?? 'it could not be compared.'}');
}

/// A `flow.json` without where its actions and masks are: the same screen can be laid
/// out a pixel differently on another operating system.
String withoutHotspots(String flowJson) {
  final flow = jsonDecode(flowJson) as Map<String, Object?>;
  for (final step in (flow['steps']! as List<Object?>).cast<Map<String, Object?>>()) {
    (step['action'] as Map<String, Object?>?)?.remove('hotspot');
    for (final mask in (step['masks'] as List<Object?>? ?? []).cast<Map<String, Object?>>()) {
      mask.remove('area');
    }
  }
  return prettyJson(flow);
}

final RegExp _pictureName = RegExp(r'^\d{2,}_[a-z0-9_]+\.png$');

/// Removes the pictures of steps the flow no longer has. Only files named like
/// a step's picture: anything else in the folder isn't ours.
void _removePictures(Directory folder, {required Set<String> except}) {
  for (final File file in folder.listSync().whereType<File>()) {
    final String name = file.uri.pathSegments.last;
    if (_pictureName.hasMatch(name) && !except.contains(name)) {
      file.deleteSync();
    }
  }
}
