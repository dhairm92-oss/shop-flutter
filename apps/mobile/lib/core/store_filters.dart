import '../services/api_client.dart';

/// How the Homepage list is ordered.
enum StoreSort { relevance, priceLowHigh, priceHighLow }

/// The choices made in the Filters sheet: sort order, price range and size.
///
/// A null [minPrice]/[maxPrice] means "no limit on that side", a null [size] means every size.
class StoreFilters {
  const StoreFilters({
    this.sort = StoreSort.relevance,
    this.minPrice,
    this.maxPrice,
    this.size,
  });

  static const StoreFilters none = StoreFilters();

  final StoreSort sort;
  final double? minPrice;
  final double? maxPrice;
  final String? size;

  /// True when at least one choice differs from the defaults.
  bool get isActive =>
      sort != StoreSort.relevance ||
      minPrice != null ||
      maxPrice != null ||
      size != null;

  /// A number from price text such as '$ 1,190' or '$19.50'; null when there is none.
  static double? parsePrice(String text) {
    final cleaned = text.replaceAll(',', '').replaceAll(RegExp(r'[^0-9.]'), '');
    if (cleaned.isEmpty) return null;
    return double.tryParse(cleaned);
  }

  /// The lowest and highest real price of [items] (items without a readable price are ignored).
  static ({double min, double max})? priceBounds(Iterable<StoreItem> items) {
    double? low;
    double? high;
    for (final item in items) {
      final price = parsePrice(item.price);
      if (price == null) continue;
      if (low == null || price < low) low = price;
      if (high == null || price > high) high = price;
    }
    if (low == null || high == null) return null;
    return (min: low, max: high);
  }

  /// '$ 1,190' style text for a price (whole numbers without decimals).
  static String formatPrice(double value) {
    final whole = value == value.roundToDouble();
    final text = whole ? value.toStringAsFixed(0) : value.toStringAsFixed(2);
    final parts = text.split('.');
    final digits = parts.first;
    final buffer = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) buffer.write(',');
      buffer.write(digits[i]);
    }
    final decimals = parts.length > 1 ? '.${parts[1]}' : '';
    return '\$ $buffer$decimals';
  }

  /// [items] filtered by price and size, then ordered. [sizesOf] gives the size titles of an
  /// item (needed only when a size is chosen); the original order is kept for equal prices.
  List<StoreItem> apply(
    List<StoreItem> items, {
    Set<String> Function(String itemId)? sizesOf,
  }) {
    final wanted = size?.trim().toLowerCase();
    final kept = <StoreItem>[];
    for (final item in items) {
      final price = parsePrice(item.price);
      if (minPrice != null && (price == null || price < minPrice!)) continue;
      if (maxPrice != null && (price == null || price > maxPrice!)) continue;
      if (wanted != null && wanted.isNotEmpty) {
        final sizes = sizesOf?.call(item.id) ?? const <String>{};
        if (!sizes.any((s) => s.trim().toLowerCase() == wanted)) continue;
      }
      kept.add(item);
    }
    if (sort == StoreSort.relevance) return kept;
    final order = <StoreItem, int>{
      for (var i = 0; i < kept.length; i++) kept[i]: i,
    };
    kept.sort((a, b) {
      final pa = parsePrice(a.price) ?? double.infinity;
      final pb = parsePrice(b.price) ?? double.infinity;
      final byPrice = sort == StoreSort.priceLowHigh
          ? pa.compareTo(pb)
          : pb.compareTo(pa);
      return byPrice != 0 ? byPrice : order[a]!.compareTo(order[b]!);
    });
    return kept;
  }

  StoreFilters copyWith({
    StoreSort? sort,
    double? minPrice,
    double? maxPrice,
    String? size,
    bool clearPrice = false,
    bool clearSize = false,
  }) {
    return StoreFilters(
      sort: sort ?? this.sort,
      minPrice: clearPrice ? null : (minPrice ?? this.minPrice),
      maxPrice: clearPrice ? null : (maxPrice ?? this.maxPrice),
      size: clearSize ? null : (size ?? this.size),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is StoreFilters &&
      other.sort == sort &&
      other.minPrice == minPrice &&
      other.maxPrice == maxPrice &&
      other.size == size;

  @override
  int get hashCode => Object.hash(sort, minPrice, maxPrice, size);
}
