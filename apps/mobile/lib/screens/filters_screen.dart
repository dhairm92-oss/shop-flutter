import 'dart:ui' show PointerDeviceKind;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/store_filters.dart';
import '../design/feedback.dart';
import '../design/theme.dart';
import '../services/api_client.dart';

/// Opens the Filters bottom sheet over the current screen. Resolves to the chosen
/// filters when "Apply Filters" is pressed, or null when the sheet is closed with the X.
///
/// [sizeCache] maps an item id to its size titles; the sheet fills it for items not yet
/// in it, so the caller can filter by size afterwards.
Future<StoreFilters?> showFiltersSheet(
  BuildContext context, {
  required ApiClient api,
  required List<StoreItem> items,
  required StoreFilters initial,
  required Map<String, Set<String>> sizeCache,
}) {
  return showModalBottomSheet<StoreFilters>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    barrierColor: themed(AppColors.surface),
    builder: (_) => FiltersScreen(
      apiClient: api,
      items: items,
      initial: initial,
      sizeCache: sizeCache,
    ),
  );
}

/// The Filters sheet (look from the Figma Filters frame, behaviour here; a design sync never
/// changes this file).
class FiltersScreen extends StatefulWidget {
  const FiltersScreen({
    super.key,
    this.apiClient,
    this.items = const <StoreItem>[],
    this.initial = StoreFilters.none,
    this.sizeCache,
  });

  final ApiClient? apiClient;
  final List<StoreItem> items;
  final StoreFilters initial;
  final Map<String, Set<String>>? sizeCache;

  @override
  State<FiltersScreen> createState() => _FiltersScreenState();
}

class _FiltersScreenState extends State<FiltersScreen> {
  late StoreSort _sort;
  late RangeValues _range;
  late String? _size;
  ({double min, double max})? _bounds;
  late final Map<String, Set<String>> _sizes;
  Future<void> _sizesLoaded = Future<void>.value();
  bool _sizesOpen = false;
  bool _applying = false;

  @override
  void initState() {
    super.initState();
    _sort = widget.initial.sort;
    _size = widget.initial.size;
    _bounds = StoreFilters.priceBounds(widget.items);
    final bounds = _bounds;
    _range = bounds == null
        ? const RangeValues(0, 0)
        : RangeValues(
            (widget.initial.minPrice ?? bounds.min).clamp(bounds.min, bounds.max).toDouble(),
            (widget.initial.maxPrice ?? bounds.max).clamp(bounds.min, bounds.max).toDouble(),
          );
    _sizes = widget.sizeCache ?? <String, Set<String>>{};
    final api = widget.apiClient;
    if (api != null && widget.items.isNotEmpty) {
      _sizesLoaded = _loadSizes(api);
    }
  }

  Future<void> _loadSizes(ApiClient api) async {
    final missing = [
      for (final item in widget.items)
        if (!_sizes.containsKey(item.id)) item.id,
    ];
    await Future.wait(
      missing.map((id) async {
        try {
          final list = await api.listItemSizes(id);
          _sizes[id] = {for (final s in list) s.title.trim()};
        } catch (_) {
          // An item whose sizes cannot be read simply never matches a size filter.
        }
      }),
    );
    if (mounted) setState(() {});
  }

  /// Every size title found on the items, in first-seen order.
  List<String> get _allSizes {
    final seen = <String>[];
    for (final item in widget.items) {
      for (final s in _sizes[item.id] ?? const <String>{}) {
        if (s.isNotEmpty && !seen.contains(s)) seen.add(s);
      }
    }
    return seen;
  }

  bool get _hasSlider {
    final bounds = _bounds;
    return bounds != null && bounds.max > bounds.min;
  }

  Future<void> _apply() async {
    if (_applying) return;
    setState(() => _applying = true);
    await _sizesLoaded;
    if (!mounted) return;
    final bounds = _bounds;
    double? low;
    double? high;
    if (bounds != null && _hasSlider) {
      if (_range.start.roundToDouble() > bounds.min.roundToDouble()) {
        low = _range.start.roundToDouble();
      }
      if (_range.end.roundToDouble() < bounds.max.roundToDouble()) {
        high = _range.end.roundToDouble();
      }
    }
    Navigator.of(context).pop(
      StoreFilters(sort: _sort, minPrice: low, maxPrice: high, size: _size),
    );
  }

  /// One line of chips that slides left and right (touch, mouse and trackpad), running
  /// to the edges of the sheet.
  Widget _chipRow(List<Widget> chips) {
    return LayoutBuilder(
      builder: (context, box) => SizedBox(
        height: 38,
        child: OverflowBox(
          minWidth: box.maxWidth + 40,
          maxWidth: box.maxWidth + 40,
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(
              scrollbars: false,
              dragDevices: const {
                PointerDeviceKind.touch,
                PointerDeviceKind.mouse,
                PointerDeviceKind.trackpad,
                PointerDeviceKind.stylus,
              },
            ),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                children: [
                  for (var i = 0; i < chips.length; i++) ...[
                    if (i > 0) const SizedBox(width: 8),
                    chips[i],
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _divider() => Container(height: 1, color: themed(AppColors.primary100));

  Widget _sortChip(String label, StoreSort value) {
    final selected = _sort == value;
    return GestureDetector(
      key: ValueKey('sort-${value.name}'),
      behavior: HitTestBehavior.opaque,
      onTap: () => setState(() => _sort = value),
      child: Container(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
        decoration: BoxDecoration(
          color: selected ? themed(AppColors.primary900) : null,
          border: selected
              ? null
              : Border.all(color: themed(AppColors.primary100)),
          borderRadius: BorderRadius.circular(AppRadii.lg),
        ),
        child: Text(
          label,
          style: AppText.b1Medium.copyWith(
            fontSize: 14,
            color: themed(selected ? AppColors.primary0 : AppColors.primary900),
          ),
        ),
      ),
    );
  }

  Widget _sizeChip(String label, String? value) {
    final selected = _size == value;
    return GestureDetector(
      key: ValueKey('size-${value ?? 'all'}'),
      behavior: HitTestBehavior.opaque,
      onTap: () => setState(() => _size = value),
      child: Container(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
        decoration: BoxDecoration(
          color: selected ? themed(AppColors.primary900) : null,
          border: selected
              ? null
              : Border.all(color: themed(AppColors.primary100)),
          borderRadius: BorderRadius.circular(AppRadii.lg),
        ),
        child: Text(
          label,
          style: AppText.b1Medium.copyWith(
            fontSize: 14,
            color: themed(selected ? AppColors.primary0 : AppColors.primary900),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bounds = _bounds;
    final sizes = _allSizes;
    final priceText = bounds == null
        ? '-'
        : _hasSlider
            ? '${StoreFilters.formatPrice(_range.start.roundToDouble())} - ${StoreFilters.formatPrice(_range.end.roundToDouble())}'
            : StoreFilters.formatPrice(bounds.min);
    return Container(
      decoration: BoxDecoration(
        color: themed(AppColors.primary0),
        borderRadius: const BorderRadius.vertical(
          top: Radius.circular(AppRadii.xl),
        ),
        boxShadow: const [
          BoxShadow(color: Color(0x26000000), blurRadius: 24, offset: Offset(0, -4)),
        ],
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: themed(AppColors.primary100),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      say(context, en: 'Filters', ar: 'الفلاتر'),
                      style: AppText.h4Semibold.copyWith(
                        fontSize: 18,
                        color: themed(AppColors.primary900),
                      ),
                    ),
                  ),
                  GestureDetector(
                    key: const ValueKey('filters-close'),
                    behavior: HitTestBehavior.opaque,
                    onTap: () => Navigator.of(context).maybePop(),
                    child: SizedBox(
                      width: 24,
                      height: 24,
                      child: SvgPicture.asset(
                        'assets/figma/filters-cancel-64a63b.svg',
                        fit: BoxFit.contain,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              _divider(),
              const SizedBox(height: 12),
              Text(
                say(context, en: 'Sort By', ar: 'ترتيب حسب'),
                style: AppText.b1Semibold.copyWith(
                  fontSize: 15,
                  color: themed(AppColors.primary900),
                ),
              ),
              const SizedBox(height: 12),
              _chipRow([
                  _sortChip(
                    say(context, en: 'Relevance', ar: 'الأكثر صلة'),
                    StoreSort.relevance,
                  ),
                  _sortChip(
                    say(context, en: 'Price: Low - High', ar: 'السعر: من الأقل'),
                    StoreSort.priceLowHigh,
                  ),
                  _sortChip(
                    say(context, en: 'Price: High - Low', ar: 'السعر: من الأعلى'),
                    StoreSort.priceHighLow,
                  ),
              ]),
              const SizedBox(height: 12),
              _divider(),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      say(context, en: 'Price', ar: 'السعر'),
                      style: AppText.b1Semibold.copyWith(
                  fontSize: 15,
                        color: themed(AppColors.primary900),
                      ),
                    ),
                  ),
                  Text(
                    priceText,
                    key: const ValueKey('price-range-text'),
                    style: AppText.b1Regular.copyWith(
                      color: themed(AppColors.primary500),
                    ),
                  ),
                ],
              ),
              if (_hasSlider)
                SliderTheme(
                  data: SliderTheme.of(context).copyWith(
                    trackHeight: 4,
                    activeTrackColor: themed(AppColors.primary900),
                    inactiveTrackColor: themed(AppColors.primary100),
                    thumbColor: themed(AppColors.primary900),
                    overlayColor: Colors.transparent,
                    rangeThumbShape: const _RingThumbShape(),
                  ),
                  child: RangeSlider(
                    key: const ValueKey('price-slider'),
                    min: bounds!.min,
                    max: bounds.max,
                    values: _range,
                    onChanged: (values) => setState(() => _range = values),
                  ),
                )
              else
                const SizedBox(height: 20),
              const SizedBox(height: 12),
              _divider(),
              const SizedBox(height: 12),
              GestureDetector(
                key: const ValueKey('size-row'),
                behavior: HitTestBehavior.opaque,
                onTap: () => setState(() => _sizesOpen = !_sizesOpen),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        say(context, en: 'Size', ar: 'المقاس'),
                        style: AppText.b1Semibold.copyWith(
                  fontSize: 15,
                          color: themed(AppColors.primary900),
                        ),
                      ),
                    ),
                    Text(
                      _size ?? say(context, en: 'All', ar: 'الكل'),
                      key: const ValueKey('size-value'),
                      style: AppText.b1Regular.copyWith(
                        color: themed(AppColors.primary500),
                      ),
                    ),
                    const SizedBox(width: 4),
                    AnimatedRotation(
                      turns: _sizesOpen ? 0.5 : 0,
                      duration: const Duration(milliseconds: 150),
                      child: SizedBox(
                        width: 12,
                        height: 12,
                        child: SvgPicture.asset(
                          'assets/figma/filters-chevron-e88306.svg',
                          fit: BoxFit.contain,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (_sizesOpen) ...[
                const SizedBox(height: 12),
                _chipRow([
                    _sizeChip(say(context, en: 'All', ar: 'الكل'), null),
                    for (final s in sizes) _sizeChip(s, s),
                ]),
              ],
              const SizedBox(height: 16),
              Row(
                children: [
                  GestureDetector(
                    key: const ValueKey('reset-filters'),
                    behavior: HitTestBehavior.opaque,
                    onTap: () => setState(() {
                      _sort = StoreSort.relevance;
                      _size = null;
                      final b = _bounds;
                      if (b != null) _range = RangeValues(b.min, b.max);
                    }),
                    child: Container(
                      height: 50,
                      padding: const EdgeInsets.symmetric(horizontal: 22),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        border: Border.all(color: themed(AppColors.primary100)),
                        borderRadius: BorderRadius.circular(AppRadii.lg),
                      ),
                      child: Text(
                        say(context, en: 'Reset', ar: 'إعادة'),
                        style: AppText.b1Medium.copyWith(
                          fontSize: 15,
                          color: themed(AppColors.primary900),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: GestureDetector(
                      key: const ValueKey('apply-filters'),
                      behavior: HitTestBehavior.opaque,
                      onTap: _apply,
                      child: Container(
                        height: 50,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: themed(AppColors.primary900),
                          borderRadius: BorderRadius.circular(AppRadii.lg),
                        ),
                        child: Text(
                          say(context, en: 'Apply Filters', ar: 'تطبيق الفلاتر'),
                          style: AppText.b1Medium.copyWith(
                            fontSize: 15,
                            color: themed(AppColors.primary0),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A round white thumb with a dark ring and a soft shadow (the slider handles).
class _RingThumbShape extends RangeSliderThumbShape {
  const _RingThumbShape();

  @override
  Size getPreferredSize(bool isEnabled, bool isDiscrete) => const Size(24, 24);

  @override
  void paint(
    PaintingContext context,
    Offset center, {
    required Animation<double> activationAnimation,
    required Animation<double> enableAnimation,
    bool isDiscrete = false,
    bool isEnabled = false,
    bool? isOnTop,
    required SliderThemeData sliderTheme,
    TextDirection? textDirection,
    Thumb? thumb,
    bool? isPressed,
  }) {
    final canvas = context.canvas;
    canvas.drawCircle(
      center + const Offset(0, 1.5),
      11,
      Paint()
        ..color = const Color(0x33000000)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
    );
    canvas.drawCircle(center, 11, Paint()..color = themed(AppColors.primary0));
    canvas.drawCircle(
      center,
      10,
      Paint()
        ..color = themed(AppColors.primary900)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
  }
}
