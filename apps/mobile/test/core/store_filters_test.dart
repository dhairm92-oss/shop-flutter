import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/store_filters.dart';
import 'package:mobile/services/api_client.dart';

StoreItem _item(String id, String price) => StoreItem(
  id: id,
  regularFitSlogan: 'Item $id',
  price: price,
  image: '',
  category: 'c',
  createdAt: '2026-01-01',
);

void main() {
  final items = [_item('1', '\$ 1,190'), _item('2', '\$ 20'), _item('3', '\$ 19.50')];

  test('parsePrice reads the number out of price text', () {
    expect(StoreFilters.parsePrice('\$ 1,190'), 1190);
    expect(StoreFilters.parsePrice('\$19.50'), 19.5);
    expect(StoreFilters.parsePrice('free'), isNull);
    expect(StoreFilters.parsePrice(''), isNull);
  });

  test('formatPrice writes thousands separators', () {
    expect(StoreFilters.formatPrice(1190), '\$ 1,190');
    expect(StoreFilters.formatPrice(20), '\$ 20');
    expect(StoreFilters.formatPrice(19.5), '\$ 19.50');
  });

  test('priceBounds uses the real prices', () {
    final bounds = StoreFilters.priceBounds(items)!;
    expect(bounds.min, 19.5);
    expect(bounds.max, 1190);
    expect(StoreFilters.priceBounds(const <StoreItem>[]), isNull);
  });

  test('defaults are not active and keep the order', () {
    expect(StoreFilters.none.isActive, isFalse);
    expect(StoreFilters.none.apply(items).map((e) => e.id), ['1', '2', '3']);
  });

  test('sorting by price both ways', () {
    expect(
      const StoreFilters(sort: StoreSort.priceLowHigh).apply(items).map((e) => e.id),
      ['3', '2', '1'],
    );
    expect(
      const StoreFilters(sort: StoreSort.priceHighLow).apply(items).map((e) => e.id),
      ['1', '2', '3'],
    );
  });

  test('price range keeps items inside it', () {
    const filters = StoreFilters(minPrice: 20, maxPrice: 100);
    expect(filters.isActive, isTrue);
    expect(filters.apply(items).map((e) => e.id), ['2']);
  });

  test('size filter uses the sizes of each item', () {
    final sizes = {
      '1': {'S', 'M'},
      '2': {'L'},
    };
    const filters = StoreFilters(size: 'l');
    expect(
      filters.apply(items, sizesOf: (id) => sizes[id] ?? <String>{}).map((e) => e.id),
      ['2'],
    );
    expect(filters.apply(items).isEmpty, isTrue);
  });
}
