import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/src/variants.dart';

/// Pictures that are committed to git next to the tests and compared on every
/// run, in `goldens/<flow>/`. `flutter test --update-goldens` writes them.
final class CommittedPictures {
  /// Creates the setting.
  const CommittedPictures({required this.compareOn});

  /// The operating system the pictures are recorded on (`macos`, `linux`).
  /// Fonts are drawn differently on another one, so there everything but the
  /// pictures and the hotspots is compared.
  final String compareOn;
}

/// How a project records its flows. Set it once, in
/// `test/flutter_test_config.dart`:
///
/// ```dart
/// Future<void> testExecutable(FutureOr<void> Function() testMain) async {
///   GoldenFlows.configure(const GoldenFlowsConfig(size: Size(360, 800)));
///   await testMain();
/// }
/// ```
final class GoldenFlowsConfig {
  /// Creates a configuration.
  const GoldenFlowsConfig({
    this.size = const Size(393, 852),
    this.density = 1,
    this.axes = const [],
    this.skip = const [],
    this.wrap,
    this.beforeFlow,
    this.afterFlow,
    this.preload,
    this.systemFont,
    this.shadows = true,
    this.committed,
  });

  /// The screen flows are recorded on, in logical pixels, when no axis sets it.
  final Size size;

  /// Picture pixels per logical pixel, when no axis sets it.
  final double density;

  /// What flows are recorded in more than once: screens, themes, languages.
  /// Every flow is recorded in each combination of their options, unless it says
  /// otherwise with `only`.
  final List<FlowAxis> axes;

  /// Combinations that aren't worth recording:
  /// `{'screen': 'small-phone', 'theme': 'dark'}`. One that names only some axes
  /// leaves out every combination with those options.
  final List<Map<String, String>> skip;

  /// Puts what every flow needs around the widget it starts with: a theme, a
  /// localisation, a scope. It is given the variant, for an option that only the
  /// project knows the meaning of.
  final Widget Function(Widget app, FlowVariant variant)? wrap;

  /// Runs before each flow: sets up fakes.
  final FutureOr<void> Function(WidgetTester tester)? beforeFlow;

  /// Runs after each flow, when its widgets are gone.
  final FutureOr<void> Function(WidgetTester tester)? afterFlow;

  /// The app's pictures. They load outside the test's fake time, so without
  /// this a step has them or not depending on what ran before.
  final List<ImageProvider> Function()? preload;

  /// The family from `pubspec.yaml` to use where the app leaves the font to the
  /// device, because a test has no device fonts. Left out, that is the Roboto
  /// that comes with Flutter.
  final String? systemFont;

  /// Whether shadows are drawn as on a device. Flutter's own tests draw them as
  /// solid shapes.
  final bool shadows;

  /// Set it to commit the pictures to git and compare them. Left out, `flutter
  /// test` runs each journey without looking at its pictures, and CI records
  /// them.
  final CommittedPictures? committed;

  /// Every variant, by name. The first has the first option of every axis.
  Map<String, FlowVariant> get variants => combine(axes, skip: skip, size: size, density: density);
}

/// The configuration of the project.
abstract final class GoldenFlows {
  static GoldenFlowsConfig _config = const GoldenFlowsConfig();

  /// What [configure] was last given, or the defaults.
  static GoldenFlowsConfig get config => _config;

  /// Sets how flows are recorded. Call it before any `flowTest`.
  static void configure(GoldenFlowsConfig config) {
    checkAxes(config.axes, config.skip);
    // Two variants with one name are found by making them.
    config.variants;
    _config = config;
  }
}
