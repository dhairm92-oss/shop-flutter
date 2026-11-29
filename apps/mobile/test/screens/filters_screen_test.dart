import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/store_filters.dart';
import 'package:mobile/screens/filters_screen.dart';
import 'package:mobile/services/api_client.dart';

class _Api extends ApiClient {
  _Api()
    : super(
        baseUrl: 'http://api.test',
        deviceIdProvider: () async => 'device-test',
      );

  @override
  Future<List<StoreItemSize>> listItemSizes(String itemId) async => [
    StoreItemSize(id: '$itemId-M', itemId: itemId, title: 'M'),
  ];
}

const _items = [
  StoreItem(id: '1', regularFitSlogan: 'A', price: '\$ 10', image: '', category: 'c', createdAt: ''),
  StoreItem(id: '2', regularFitSlogan: 'B', price: '\$ 30', image: '', category: 'c', createdAt: ''),
];

Future<StoreFilters?> _open(WidgetTester tester, StoreFilters initial) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  StoreFilters? result;
  var done = false;
  await tester.pumpWidget(
    MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async {
              result = await showFiltersSheet(
                context,
                api: _Api(),
                items: _items,
                initial: initial,
                sizeCache: <String, Set<String>>{},
              );
              done = true;
            },
            child: const Text('open'),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  expect(done, isFalse);
  return result;
}

void main() {
  testWidgets('shows the real price range of the products', (tester) async {
    await _open(tester, StoreFilters.none);
    expect(find.text('\$ 10 - \$ 30'), findsOneWidget);
    expect(find.text('Relevance'), findsOneWidget);
    expect(find.text('Price: Low - High'), findsOneWidget);
    expect(find.text('Price: High - Low'), findsOneWidget);
  });

  testWidgets('Apply Filters with no change returns the default filters',
      (tester) async {
    StoreFilters? got;
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () async => got = await showFiltersSheet(
              context,
              api: _Api(),
              items: _items,
              initial: StoreFilters.none,
              sizeCache: <String, Set<String>>{},
            ),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('sort-priceLowHigh')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('sort-priceLowHigh')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('size-row')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('size-M')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('size-M')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('apply-filters')));
    await tester.pumpAndSettle();

    expect(got?.sort, StoreSort.priceLowHigh);
    expect(got?.size, 'M');
    expect(got?.minPrice, isNull);
    expect(got?.maxPrice, isNull);
  });

  testWidgets('the X closes the sheet without a result', (tester) async {
    await _open(tester, StoreFilters.none);
    await tester.tap(find.byKey(const ValueKey('filters-close')));
    await tester.pumpAndSettle();
    expect(find.text('Apply Filters'), findsNothing);
  });
}
