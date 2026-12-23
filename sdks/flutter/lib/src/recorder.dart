import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:golden_flows/src/config.dart';
import 'package:golden_flows/src/flow_error.dart';
import 'package:golden_flows/src/fonts.dart';
import 'package:golden_flows/src/model.dart';
import 'package:golden_flows/src/variants.dart';

final RegExp _snakeCase = RegExp(r'^[a-z0-9_]+$');

/// Throws unless [name] can be part of a file name and an address.
void checkName(String what, String name) {
  if (_snakeCase.hasMatch(name)) return;
  throw FlowError(
    'invalid_name',
    'The $what "$name" is part of a file name: use lowercase letters, digits and underscores.',
  );
}

/// Records one journey, screen by screen. `flowTest` makes it.
final class FlowRecorder {
  /// Creates a recorder for one run of a flow.
  FlowRecorder(
    this._tester,
    this._declaration,
    this._config,
    this.variant, {
    required this.takesPictures,
  });

  final WidgetTester _tester;
  final FlowDeclaration _declaration;
  final GoldenFlowsConfig _config;

  /// Whether this run needs pictures at all.
  final bool takesPictures;

  /// The variant being recorded, for a flow that has to know it.
  final FlowVariant variant;

  /// The pictures so far, by file name.
  final Map<String, Uint8List> pictures = {};

  final GlobalKey _screen = GlobalKey();
  final List<FlowStepDocument> _steps = [];
  final Map<String, String> _conditions = {};
  FlowActionDocument? _pending;
  String? _entry;
  bool _started = false;

  /// Says what the screens are based on, as data a person can filter by:
  /// `{'account': 'under review', 'cards': 'none yet'}`. Best called by the
  /// project's own test setup, so it can't drift from what is recorded.
  void given(Map<String, String> conditions) {
    for (final MapEntry(key: name, :value) in conditions.entries) {
      checkName('condition', name);
      if (value.trim().isEmpty) {
        throw FlowError(
          'invalid_condition',
          'The condition "$name" of ${_declaration.id} is empty.',
        );
      }
    }
    _conditions.addAll(conditions);
  }

  /// Shows [app] at the variant's size with the app's real fonts. [entry] says
  /// how a person gets to this first screen: `Cart → Checkout`.
  ///
  /// Pass `settle: false` when the first screen never stops moving.
  Future<void> start(Widget app, {String? entry, bool settle = true}) async {
    if (_started) {
      throw FlowError(
        'already_started',
        '${_declaration.id} calls start twice. Record a second flow instead.',
      );
    }
    _started = true;
    _entry = entry;
    await loadAppFonts(systemFont: _config.systemFont);
    _applyVariant();
    final Widget wrapped = _config.wrap?.call(app, variant) ?? app;
    await _tester.pumpWidget(RepaintBoundary(key: _screen, child: wrapped));
    await _preload();
    await _settle(settle);
  }

  /// Records the screen as it is now. [name] says what the user sees
  /// (`amount_entered`), not what was tapped.
  ///
  /// [note] says what to notice that the picture doesn't show. [problem] says
  /// what is wrong on this screen: a known issue in the product. Pass `settle:
  /// false` on a screen that never stops moving, such as a loader.
  ///
  /// [masks] covers what can't be drawn the same twice, such as a map, and says
  /// why: `{find.byType(LiveMap): 'The map loads its own pictures'}`. Nobody
  /// sees a change behind a mask, so give the app fixed data instead when you
  /// can. Every mask is shown to whoever looks at the flow.
  Future<void> step(
    String name, {
    bool settle = true,
    String? note,
    String? problem,
    Map<Finder, String> masks = const {},
  }) async {
    checkName('step', name);
    if (!_started) {
      throw FlowError(
        'not_started',
        '${_declaration.id} records "$name" before start(app): nothing is on the screen yet.',
      );
    }
    await _settle(settle);
    if (_steps.isNotEmpty) _steps.last.action = _pending;
    _pending = null;

    final String number = '${_steps.length + 1}'.padLeft(2, '0');
    final FlowStepDocument recorded = FlowStepDocument(
      name: name,
      image: '${number}_$name.png',
      note: note,
      problem: problem,
      masks: [for (final MapEntry(:key, :value) in masks.entries) ..._masksOn(key, value, name)],
    );
    _steps.add(recorded);
    if (takesPictures) pictures[recorded.image] = await _picture(recorded.masks);
  }

  List<FlowMaskDocument> _masksOn(Finder finder, String reason, String step) {
    final List<FlowMaskDocument> found = [
      for (final Element element in finder.evaluate())
        if (_areaOf(element) case final FlowArea area) FlowMaskDocument(area, reason),
    ];
    if (found.isEmpty) {
      throw FlowError(
        'mask_not_found',
        '${_declaration.id}: the mask for "$reason" covers nothing on "$step". Find what is on the '
            'screen, or take the mask away.',
      );
    }
    if (reason.trim().isEmpty) {
      throw FlowError(
        'mask_without_reason',
        '${_declaration.id}: a mask on "$step" has no reason. Say why that part can\'t be recorded.',
      );
    }
    return found;
  }

  /// Taps what [finder] finds. [label] is what a person taps, as they see it,
  /// and is recorded as `Tap “label”`, or as [description] when given.
  Future<void> tap(Finder finder, String label, {String? description}) async {
    _record(
      FlowActionDocument(
        description ?? 'Tap “$label”',
        type: FlowActionType.tap,
        target: label,
        hotspot: _place(finder),
      ),
    );
    await _tester.tap(finder);
    await _tester.pump();
  }

  /// Types [text] into the field [finder] finds. [into] names the field as a
  /// person sees it. Recorded as `Type “text” into field`, or as [description]
  /// when what is typed isn't what is shown.
  Future<void> enterText(
    Finder finder,
    String text, {
    required String into,
    String? description,
  }) async {
    _record(
      FlowActionDocument(
        description ?? 'Type “$text” into $into',
        type: FlowActionType.type,
        target: into,
        value: text,
        hotspot: _place(finder),
      ),
    );
    await _tester.enterText(finder, text);
    await _tester.pump();
  }

  /// Records something done directly on the `WidgetTester` (a scroll, a swipe)
  /// or by nobody (time passes, a message arrives). Call it before doing it.
  void action(String description, {FlowActionType? type}) =>
      _record(FlowActionDocument(description, type: type));

  void _record(FlowActionDocument action) {
    if (_steps.isEmpty) {
      throw FlowError(
        'action_before_first_step',
        '${_declaration.id}: "${action.text}" has no screen to belong to. Say how to reach the first '
            'screen with start(app, entry: …), or record a step before it.',
      );
    }
    if (_pending case final FlowActionDocument before) {
      // The viewer walks a person through the flow by the place of the action
      // on the picture. After the first one the screen has changed.
      throw FlowError(
        'two_actions',
        '${_declaration.id}: "${action.text}" follows "${before.text}" on the same screen. One '
            'action leads from a screen to the next: record a step after each one.',
      );
    }
    _pending = action;
  }

  /// Ends the flow and returns what was recorded.
  FlowDocument finish() {
    if (_pending case final FlowActionDocument last) {
      throw FlowError(
        'action_after_last_step',
        '${_declaration.id} ends with an action (${last.text}). Record a step for the screen it '
            'leads to.',
      );
    }
    if (_steps.isEmpty) {
      throw FlowError(
        'no_steps',
        '${_declaration.id} records nothing: call flow.step(…) for each screen.',
      );
    }
    return FlowDocument(
      declaration: _declaration,
      variant: variant.name == FlowVariant.defaultName ? null : variant.name,
      conditions: _conditions,
      entry: _entry,
      steps: _steps,
    );
  }

  /// Takes the app off the screen. Its timers would otherwise outlive the test,
  /// which Flutter reports as an error.
  Future<void> removeApp() async {
    if (!_started) return;
    await _tester.pumpWidget(const SizedBox.shrink());
    await _tester.pump(const Duration(seconds: 1));
  }

  void _applyVariant() {
    _tester.view
      ..physicalSize = variant.size * variant.density
      ..devicePixelRatio = variant.density;
    addTearDown(_tester.view.reset);
    if (variant.brightness case final Brightness brightness) {
      _tester.platformDispatcher.platformBrightnessTestValue = brightness;
    }
    if (variant.locale case final Locale locale) {
      _tester.platformDispatcher
        ..localeTestValue = locale
        ..localesTestValue = [locale];
    }
    addTearDown(_tester.platformDispatcher.clearAllTestValues);
  }

  Future<void> _preload() async {
    final List<ImageProvider> images = _config.preload?.call() ?? const [];
    if (images.isEmpty) return;
    final BuildContext context = _screen.currentContext!;
    await _tester.runAsync(
      () => Future.wait([for (final image in images) precacheImage(image, context)]),
    );
  }

  Future<void> _settle(bool settle) async {
    if (settle) {
      await _tester.pumpAndSettle();
      return;
    }
    for (int frame = 0; frame < 3; frame++) {
      await _tester.pump(const Duration(milliseconds: 100));
    }
  }

  Future<Uint8List> _picture(List<FlowMaskDocument> masks) async {
    final boundary = _screen.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final Uint8List? png = await _tester.runAsync<Uint8List>(() async {
      final ui.Image drawn = await boundary.toImage(pixelRatio: variant.density);
      final ui.Image image = masks.isEmpty ? drawn : await _covered(drawn, masks);
      try {
        final ByteData? data = await image.toByteData(format: ui.ImageByteFormat.png);
        return data!.buffer.asUint8List();
      } finally {
        image.dispose();
      }
    });
    if (png == null) {
      throw FlowError(
        'no_picture',
        '${_declaration.id}: Flutter could not write a picture of "${_steps.last.name}".',
      );
    }
    return png;
  }

  /// [image] with a plain box over each mask, in its place: [image] is gone after it.
  static Future<ui.Image> _covered(ui.Image image, List<FlowMaskDocument> masks) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..drawImage(image, Offset.zero, Paint());
    for (final FlowMaskDocument(area: FlowArea(:x, :y, :width, :height)) in masks) {
      // Whole pixels, one more on each side: no edge of what is behind shows through.
      final Rect box = Rect.fromLTRB(
        (x * image.width).floorToDouble() - 1,
        (y * image.height).floorToDouble() - 1,
        ((x + width) * image.width).ceilToDouble() + 1,
        ((y + height) * image.height).ceilToDouble() + 1,
      );
      canvas.drawRect(box, Paint()..color = const Color(0xFF9AA0A6));
    }
    final ui.Picture picture = recorder.endRecording();
    try {
      return await picture.toImage(image.width, image.height);
    } finally {
      picture.dispose();
      image.dispose();
    }
  }

  /// Where [finder] is on the screen, read before the action happens. Null when
  /// it isn't exactly one widget with a place: a hint for the viewer, never a
  /// reason to fail.
  FlowArea? _place(Finder finder) {
    final List<Element> found = finder.evaluate().toList();
    return found.length == 1 ? _areaOf(found.single) : null;
  }

  FlowArea? _areaOf(Element element) {
    final RenderObject? box = element.renderObject;
    if (box is! RenderBox || !box.hasSize) return null;
    return FlowArea.of(box.localToGlobal(Offset.zero) & box.size, variant.size);
  }
}
