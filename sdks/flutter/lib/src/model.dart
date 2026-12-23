import 'dart:convert';
import 'dart:ui';

import 'package:golden_flows/src/version.dart';

/// Whether a journey reaches its goal.
enum FlowKind {
  /// It reaches its goal under the flags and conditions the flow declares. A
  /// flag that is off, an empty list and a user who backs out are happy paths.
  happy,

  /// Something fails or is refused on the way.
  unhappy,
}

/// What kind of thing the user does.
enum FlowActionType {
  /// A tap or a click.
  tap,

  /// Text typed into a field.
  type,

  /// Moving through content.
  scroll,

  /// A swipe or a drag.
  swipe,

  /// Nothing: time passes.
  wait,

  /// Anything else, such as a push message that arrives.
  other,
}

/// Where to read more about a flow: a ticket, a design.
final class FlowLink {
  /// Creates a link. [url] is http or https.
  const FlowLink(this.title, this.url);

  /// What the link is.
  final String title;

  /// Its address.
  final String url;

  /// The link in the format.
  Map<String, Object?> toJson() => {'title': title, 'url': url};
}

/// What a flow's test declares about it.
final class FlowDeclaration {
  /// Creates a declaration.
  const FlowDeclaration({
    required this.feature,
    required this.name,
    required this.title,
    required this.kind,
    this.flags = const {},
    this.tags = const [],
    this.owners = const [],
    this.links = const [],
    this.renamedFrom = const [],
    this.meta = const {},
    this.outcome,
    this.source,
  });

  /// The part of the product the flow belongs to.
  final String feature;

  /// Unique within the feature.
  final String name;

  /// What the journey is, as a person would say it.
  final String title;

  /// Whether it reaches its goal.
  final FlowKind kind;

  /// The feature flags it is recorded with, each a [bool] or a [String].
  final Map<String, Object> flags;

  /// Words to filter by.
  final List<String> tags;

  /// Who to ask.
  final List<String> owners;

  /// Where to read more.
  final List<FlowLink> links;

  /// Addresses the flow had before.
  final List<String> renamedFrom;

  /// Anything else to keep with the flow.
  final Map<String, String> meta;

  /// How the journey ends, when the last screen doesn't say it.
  final String? outcome;

  /// The test file, relative to its package.
  final String? source;

  /// `<feature>/<name>`: the flow's address.
  String get id => '$feature/$name';
}

/// A recorded flow: `flow.json`.
final class FlowDocument {
  /// Creates a document from what was declared and recorded.
  const FlowDocument({
    required this.declaration,
    required this.steps,
    this.variant,
    this.conditions = const {},
    this.entry,
  });

  /// What the test declares.
  final FlowDeclaration declaration;

  /// The variant, or null for the default one.
  final String? variant;

  /// What the screens are based on.
  final Map<String, String> conditions;

  /// How a person reaches the first screen.
  final String? entry;

  /// The screens, in order.
  final List<FlowStepDocument> steps;

  /// The flow in the format. Empty fields are left out.
  Map<String, Object?> toJson() => {
    'schema': flowFormatVersion,
    'feature': declaration.feature,
    'name': declaration.name,
    'variant': ?variant,
    if (declaration.renamedFrom.isNotEmpty) 'renamedFrom': declaration.renamedFrom,
    'title': declaration.title,
    'kind': declaration.kind.name,
    if (declaration.flags.isNotEmpty) 'flags': declaration.flags,
    if (conditions.isNotEmpty) 'conditions': conditions,
    if (declaration.tags.isNotEmpty) 'tags': declaration.tags,
    if (declaration.owners.isNotEmpty) 'owners': declaration.owners,
    if (declaration.links.isNotEmpty)
      'links': [for (final link in declaration.links) link.toJson()],
    'source': ?declaration.source,
    if (declaration.meta.isNotEmpty) 'meta': declaration.meta,
    'entry': ?entry,
    'outcome': ?declaration.outcome,
    'steps': [for (final step in steps) step.toJson()],
  };
}

/// One screen of a recorded flow.
final class FlowStepDocument {
  /// Creates a step.
  FlowStepDocument({
    required this.name,
    required this.image,
    this.note,
    this.problem,
    this.masks = const [],
  });

  /// What the user sees.
  final String name;

  /// The picture's file name.
  final String image;

  /// What to notice that the picture doesn't show.
  final String? note;

  /// A known issue on this screen.
  final String? problem;

  /// The parts of the picture that are covered.
  final List<FlowMaskDocument> masks;

  /// What the user does to reach the next screen.
  FlowActionDocument? action;

  /// The step in the format.
  Map<String, Object?> toJson() => {
    'name': name,
    'image': image,
    'action': ?action?.toJson(),
    'note': ?note,
    if (problem case final String text) 'problem': {'text': text},
    if (masks.isNotEmpty) 'masks': [for (final mask in masks) mask.toJson()],
  };
}

/// A part of a screen that is covered in its picture.
final class FlowMaskDocument {
  /// Creates a mask.
  const FlowMaskDocument(this.area, this.reason);

  /// What is covered.
  final FlowArea area;

  /// Why it can't be recorded.
  final String reason;

  /// The mask in the format.
  Map<String, Object?> toJson() => {'area': area.toJson(), 'reason': reason};
}

/// One thing the user does.
final class FlowActionDocument {
  /// Creates an action.
  const FlowActionDocument(this.text, {this.type, this.target, this.value, this.hotspot});

  /// The action as a person reads it.
  final String text;

  /// What kind it is.
  final FlowActionType? type;

  /// What it is done to, as the user sees it.
  final String? target;

  /// What is typed.
  final String? value;

  /// Where on the picture it happens.
  final FlowArea? hotspot;

  /// The action in the format.
  Map<String, Object?> toJson() => {
    'text': text,
    'type': ?type?.name,
    'target': ?target,
    'value': ?value,
    'hotspot': ?hotspot?.toJson(),
  };
}

/// A rectangle on a picture in fractions of it, so it holds at any size.
final class FlowArea {
  const FlowArea._(this.x, this.y, this.width, this.height);

  /// The part of [rect] that is on a screen of [size], both in logical pixels.
  /// Null when none of it is, as for a widget scrolled out of view. Rounded to
  /// 4 places, so recording again doesn't change it on float noise.
  static FlowArea? of(Rect rect, Size size) {
    final Rect seen = rect.intersect(Offset.zero & size);
    if (seen.width <= 0 || seen.height <= 0) return null;
    double fraction(double part, double whole) => (part / whole * 10000).round() / 10000;
    final FlowArea area = FlowArea._(
      fraction(seen.left, size.width),
      fraction(seen.top, size.height),
      fraction(seen.width, size.width),
      fraction(seen.height, size.height),
    );
    return area.width > 0 && area.height > 0 ? area : null;
  }

  /// The left edge.
  final double x;

  /// The top edge.
  final double y;

  /// The width.
  final double width;

  /// The height.
  final double height;

  /// The area in the format.
  Map<String, Object?> toJson() => {'x': x, 'y': y, 'width': width, 'height': height};
}

/// [json] as a file people can read and compare: indented, with a last newline.
String prettyJson(Map<String, Object?> json) =>
    '${const JsonEncoder.withIndent('  ').convert(json)}\n';
