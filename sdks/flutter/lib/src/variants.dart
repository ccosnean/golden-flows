import 'package:flutter/widgets.dart';
import 'package:golden_flows/src/flow_error.dart';

/// One way in which the flows of a project are recorded more than once: the
/// screen, the theme, the language, or anything else.
///
/// ```dart
/// FlowAxis('screen', [
///   FlowOption('phone', size: Size(393, 852)),
///   FlowOption('tablet', size: Size(834, 1194)),
/// ])
/// ```
final class FlowAxis {
  /// Creates an axis.
  const FlowAxis(this.id, this.options, {this.title});

  /// Lowercase words with dashes, such as `text-size`.
  final String id;

  /// The name people see. Made from [id] when left out.
  final String? title;

  /// What can be chosen, in the order people see it. The first is the default,
  /// so add new ones after it.
  final List<FlowOption> options;

  /// The axis in the format.
  Map<String, Object?> toJson() => {
    'id': id,
    'title': ?title,
    'options': [for (final option in options) option.toJson()],
  };
}

/// One choice on a [FlowAxis], and what it sets.
///
/// All options of an axis set the same things. An option that sets nothing
/// means what the project makes of it: `GoldenFlowsConfig.wrap` is given the
/// options of the variant being recorded.
final class FlowOption {
  /// Creates an option.
  const FlowOption(this.id, {this.title, this.size, this.density, this.brightness, this.locale});

  /// Lowercase words with dashes, such as `small-phone`.
  final String id;

  /// The name people see. Made from [id] when left out.
  final String? title;

  /// The screen, in logical pixels.
  final Size? size;

  /// Picture pixels per logical pixel.
  final double? density;

  /// The theme the device asks for.
  final Brightness? brightness;

  /// The language of the device.
  final Locale? locale;

  /// The names of what it sets.
  Set<String> get _sets => {
    if (size != null) 'size',
    if (density != null) 'density',
    if (brightness != null) 'brightness',
    if (locale != null) 'locale',
  };

  /// The option in the format.
  Map<String, Object?> toJson() => {
    'id': id,
    'title': ?title,
    ..._settingsJson(size: size, density: density, brightness: brightness, locale: locale),
  };
}

/// One option of every axis together: what a flow is recorded in.
final class FlowVariant {
  const FlowVariant._({
    required this.name,
    required this.options,
    required this.size,
    required this.density,
    required this.brightness,
    required this.locale,
  });

  /// The name of the variant with the first option of every axis.
  static const String defaultName = 'default';

  /// Its options that aren't the first of their axis, such as `tablet-dark`.
  /// Because the first ones are left out, a flow keeps its history when a
  /// project gets another axis.
  final String name;

  /// Its option on each axis: `{'screen': 'tablet', 'theme': 'dark'}`.
  final Map<String, String> options;

  /// The screen, in logical pixels.
  final Size size;

  /// Picture pixels per logical pixel.
  final double density;

  /// The theme the device asks for.
  final Brightness? brightness;

  /// The language of the device.
  final Locale? locale;

  /// The variant in the format.
  Map<String, Object?> toJson() => {
    ..._settingsJson(size: size, density: density, brightness: brightness, locale: locale),
    if (options.isNotEmpty) 'options': options,
  };
}

Map<String, Object?> _settingsJson({
  Size? size,
  double? density,
  Brightness? brightness,
  Locale? locale,
}) => {
  if (size != null) ...{'width': size.width.round(), 'height': size.height.round()},
  'density': ?density,
  'theme': ?brightness?.name,
  'locale': ?locale?.toLanguageTag(),
};

/// Every combination of [axes] but those that [skip] matches, by name.
Map<String, FlowVariant> combine(
  List<FlowAxis> axes, {
  required List<Map<String, String>> skip,
  required Size size,
  required double density,
}) {
  List<List<FlowOption>> combinations = [[]];
  for (final axis in axes) {
    combinations = [
      for (final before in combinations)
        for (final option in axis.options) [...before, option],
    ];
  }
  final Map<String, FlowVariant> variants = {};
  for (final chosen in combinations) {
    final Map<String, String> options = {
      for (final (int at, FlowOption option) in chosen.indexed) axes[at].id: option.id,
    };
    if (skip.any((some) => some.entries.every((one) => options[one.key] == one.value))) continue;
    final String name = [
      for (final (int at, FlowOption option) in chosen.indexed)
        if (option.id != axes[at].options.first.id) option.id,
    ].join('-');
    final FlowVariant variant = FlowVariant._(
      name: name.isEmpty ? FlowVariant.defaultName : name,
      options: options,
      size: _setBy(chosen, (option) => option.size) ?? size,
      density: _setBy(chosen, (option) => option.density) ?? density,
      brightness: _setBy(chosen, (option) => option.brightness),
      locale: _setBy(chosen, (option) => option.locale),
    );
    if (variants.containsKey(variant.name)) {
      _invalid(
        'two variants would be called "${variant.name}": ${variants[variant.name]!.options} and '
        '$options. Give an option another id.',
      );
    }
    variants[variant.name] = variant;
  }
  return variants;
}

T? _setBy<T>(List<FlowOption> chosen, T? Function(FlowOption option) read) {
  for (final option in chosen) {
    if (read(option) case final T value) return value;
  }
  return null;
}

final RegExp _id = RegExp(r'^[a-z0-9]+(-[a-z0-9]+)*$');

Never _invalid(String what) => throw FlowError('invalid_config', 'GoldenFlowsConfig: $what');

/// Throws when [axes] contradict each other, or [skip] names what isn't there.
void checkAxes(List<FlowAxis> axes, List<Map<String, String>> skip) {
  final Map<String, String> setBy = {};
  final Set<String> seen = {};
  for (final axis in axes) {
    _checkId('axis', axis.id);
    if (!seen.add(axis.id)) _invalid('the axis "${axis.id}" is there twice.');
    if (axis.options.isEmpty) _invalid('the axis "${axis.id}" has no options.');
    final Set<String> sets = axis.options.first._sets;
    for (final setting in sets) {
      final String other = setBy.putIfAbsent(setting, () => axis.id);
      if (other != axis.id) {
        _invalid('the axes "$other" and "${axis.id}" both set the $setting. Only one can.');
      }
    }
    final Set<String> options = {};
    for (final option in axis.options) {
      _checkId('option', option.id);
      if (!options.add(option.id)) {
        _invalid('the option "${option.id}" of "${axis.id}" is there twice.');
      }
      if (option._sets.length != sets.length || !option._sets.containsAll(sets)) {
        _invalid(
          'the options of "${axis.id}" have to set the same: "${axis.options.first.id}" sets '
          '${_list(sets)}, "${option.id}" sets ${_list(option._sets)}.',
        );
      }
    }
  }
  for (final some in skip) {
    checkOptions(axes, some.map((axis, option) => MapEntry(axis, {option})), _invalid);
    if (axes.every((axis) => (some[axis.id] ?? axis.options.first.id) == axis.options.first.id)) {
      _invalid('skip $some leaves out the first option of every axis, which is the default.');
    }
  }
}

void _checkId(String what, String id) {
  if (!_id.hasMatch(id)) {
    _invalid('the $what "$id" needs lowercase words with dashes, such as small-phone.');
  }
}

String _list(Set<String> settings) => settings.isEmpty ? 'nothing' : settings.join(', ');

/// Calls [invalid] when [chosen] names an axis or an option that isn't there.
void checkOptions(
  List<FlowAxis> axes,
  Map<String, Set<String>> chosen,
  Never Function(String what) invalid,
) {
  for (final MapEntry(key: id, value: options) in chosen.entries) {
    final FlowAxis? axis = axes.where((axis) => axis.id == id).firstOrNull;
    if (axis == null) {
      invalid('"$id" is not one of the axes: ${axes.map((axis) => axis.id).join(', ')}.');
    }
    final List<String> known = [for (final option in axis.options) option.id];
    for (final option in options) {
      if (!known.contains(option)) {
        invalid('"$option" is not an option of "$id": ${known.join(', ')}.');
      }
    }
  }
}
