import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/product_details_view.dart';
import 'package:mobile/screens/product_details_screen.dart';
import 'package:mobile/services/api_client.dart';

const StoreItem _item = StoreItem(
  id: 'item-1',
  regularFitSlogan: 'REGULAR FIT SLOGAN X',
  price: 'PKR 7,777',
  image: '',
  category: 'T-Shirts',
  createdAt: '2026-01-01T00:00:00.000Z',
);

ReviewSummary _summary({double average = 4.5, int count = 45}) {
  return ReviewSummary(
    reviews: const <StoreReview>[],
    count: count,
    average: average,
    breakdown: const <int, int>{1: 0, 2: 0, 3: 0, 4: 0, 5: 0},
  );
}

class _FakeApi extends ApiClient {
  _FakeApi({
    this.failItem = false,
    this.toggleGate,
    this.favorites = const <String>[],
    this.item = _item,
    this.sizes = const <String>['S', 'M'],
    this.failSizes = false,
    this.sizesGate,
    this.failAdd = false,
  }) : super(
         baseUrl: 'http://api.test',
         deviceIdProvider: () async => 'test-device',
       );

  final bool failItem;
  final Completer<void>? toggleGate;
  final List<String> favorites;
  final StoreItem item;
  final List<String> sizes;
  final bool failSizes;
  final Completer<void>? sizesGate;
  final bool failAdd;
  final List<String> added = <String>[];
  final List<String> sizeRequests = <String>[];
  int toggleCalls = 0;
  final List<String> requestedIds = <String>[];

  @override
  Future<StoreItem> getStoreItem(String id) async {
    requestedIds.add(id);
    if (failItem) {
      throw const ApiException('boom', statusCode: 500);
    }
    return item;
  }

  @override
  Future<StoreCart> addToStoreCart(
    String itemId, {
    String? size,
    int quantity = 1,
  }) async {
    if (failAdd) throw const ApiException('cart down', statusCode: 500);
    added.add('$itemId ${size ?? '-'}');
    return const StoreCart();
  }

  @override
  Future<List<StoreItemSize>> listItemSizes(String itemId) async {
    sizeRequests.add(itemId);
    final gate = sizesGate;
    if (gate != null) await gate.future;
    if (failSizes) {
      throw const ApiException('sizes down', statusCode: 500);
    }
    return [
      for (var i = 0; i < sizes.length; i++)
        StoreItemSize(
          id: 'size-$i',
          itemId: itemId,
          title: sizes[i],
          sortOrder: i,
        ),
    ];
  }

  @override
  Future<ReviewSummary> getStoreReviews(String itemId) async => _summary();

  @override
  Future<List<Map<String, dynamic>>> listStoreFavorites() async {
    return favorites.map((id) => <String, dynamic>{'itemId': id}).toList();
  }

  @override
  Future<Map<String, dynamic>> toggleStoreFavorite(String itemId) async {
    toggleCalls++;
    final gate = toggleGate;
    if (gate != null) await gate.future;
    return <String, dynamic>{'favorited': true};
  }
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  void Function(Object?)? onReviews,
}) async {
  tester.view.physicalSize = const Size(390.0, 844.0);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: ProductDetailsScreen(itemId: 'item-1', apiClient: api),
      onGenerateRoute: (settings) {
        if (settings.name == DesignRoutes.homepage) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('home-screen')),
          );
        }
        if (settings.name == DesignRoutes.notifications) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('notifications-screen')),
          );
        }
        if (settings.name == DesignRoutes.reviews) {
          onReviews?.call(settings.arguments);
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('reviews-screen')),
          );
        }
        return null;
      },
    ),
  );
}

ProductDetailsView _view(WidgetTester tester) {
  return tester.widget<ProductDetailsView>(find.byType(ProductDetailsView));
}

/// Lets a toast leave the screen so no timer stays pending.
Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  testWidgets('returns the Figma view, empty until the item loads', (
    tester,
  ) async {
    await _pump(tester, _FakeApi());
    expect(find.byType(ProductDetailsView), findsOneWidget);
    expect(_view(tester).regularFitSloganText, '');
    await tester.pumpAndSettle();
    expect(_view(tester).regularFitSloganText, 'REGULAR FIT SLOGAN X');
  });

  testWidgets('fills the text props and imageUrl from the API', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.pumpAndSettle();
    final view = _view(tester);
    expect(view.regularFitSloganText, 'REGULAR FIT SLOGAN X');
    expect(view.priceText, 'PKR 7,777');
    expect(view.ratingText, '4.5/5');
    expect(view.countText, ' (45 reviews)');
    expect(view.descriptionText, 'T-Shirts');
    expect(view.imageUrl, '');
    expect(api.requestedIds, ['item-1']);
  });

  testWidgets('resolves a relative image path against the API base URL', (
    tester,
  ) async {
    final api = _FakeApi(
      item: const StoreItem(
        id: 'item-1',
        regularFitSlogan: 'REGULAR FIT SLOGAN X',
        price: 'PKR 7,777',
        image: '/images/tee.png',
        category: 'T-Shirts',
        createdAt: '2026-01-01T00:00:00.000Z',
      ),
    );
    await _pump(tester, api);
    await tester.pumpAndSettle();

    expect(_view(tester).imageUrl, 'http://api.test/images/tee.png');
  });

  testWidgets('keeps an absolute image URL unchanged', (tester) async {
    final api = _FakeApi(
      item: const StoreItem(
        id: 'item-1',
        regularFitSlogan: 'REGULAR FIT SLOGAN X',
        price: 'PKR 7,777',
        image: 'https://cdn.example.com/tee.png',
        category: 'T-Shirts',
        createdAt: '2026-01-01T00:00:00.000Z',
      ),
    );
    await _pump(tester, api);
    await tester.pumpAndSettle();

    expect(_view(tester).imageUrl, 'https://cdn.example.com/tee.png');
  });

  testWidgets('tapping the reviews link opens Reviews for the same item', (
    tester,
  ) async {
    Object? received;
    await _pump(tester, _FakeApi(), onReviews: (args) => received = args);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onV40545Reviews')));
    await tester.pumpAndSettle();
    expect(find.text('reviews-screen'), findsOneWidget);
    expect(received, 'item-1');
  });

  testWidgets('the heart toggles the favourite through the API', (
    tester,
  ) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onHeart')));
    await tester.pump();
    await tester.pump();
    expect(api.toggleCalls, 1);
    expect(find.text('Added to favourites'), findsOneWidget);
    expect(_view(tester).favorite, isTrue);
    expect(find.byKey(const ValueKey('heart-filled')), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('the heart ignores taps while a request is running', (
    tester,
  ) async {
    final gate = Completer<void>();
    final api = _FakeApi(toggleGate: gate);
    await _pump(tester, api);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onHeart')));
    await tester.pump();
    await tester.tap(
      find.byKey(const ValueKey('onHeart')),
      warnIfMissed: false,
    );
    await tester.pump();
    expect(api.toggleCalls, 1);
    gate.complete();
    await tester.pump();
    await tester.pump();
    expect(api.toggleCalls, 1);
    await _drain(tester);
  });

  testWidgets('add to cart asks for a size first when none is chosen', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onAddToCart')));
    await tester.pump();
    await tester.pump();
    expect(find.text('Choose a size first'), findsOneWidget);
    expect(api.added, isEmpty);
    await _drain(tester);
  });

  testWidgets('add to cart puts the item with the chosen size in the cart', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.pumpAndSettle();
    _view(tester).onSmallsTap!(1);
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('onAddToCart')));
    await tester.pump();
    await tester.pump();
    expect(api.added, ['item-1 M']);
    expect(find.text('Added to cart'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('add to cart without sizes sends no size', (tester) async {
    final api = _FakeApi(sizes: const <String>[]);
    await _pump(tester, api);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onAddToCart')));
    await tester.pump();
    await tester.pump();
    expect(api.added, ['item-1 -']);
    await _drain(tester);
  });

  testWidgets('add to cart reports a failure', (tester) async {
    await _pump(tester, _FakeApi(failAdd: true));
    await tester.pumpAndSettle();
    _view(tester).onSmallsTap!(0);
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('onAddToCart')));
    await tester.pump();
    await tester.pump();
    expect(find.text('cart down'), findsOneWidget);
    expect(find.text('Added to cart'), findsNothing);
    await _drain(tester);
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    expect(_view(tester).onBell, isNotNull);
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(find.text('notifications-screen'), findsOneWidget);
  });

  testWidgets('the back arrow opens Home when there is nothing to go back to', (
    tester,
  ) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    expect(_view(tester).onBack, isNotNull);
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('home-screen'), findsOneWidget);
  });

  testWidgets('shows the two sizes returned by the API', (tester) async {
    final api = _FakeApi(sizes: const ['XS', 'XXL']);
    await _pump(tester, api);
    await tester.pumpAndSettle();

    final smalls = _view(tester).smalls;
    expect(smalls, isNotNull);
    expect(smalls!.map((size) => size.title), ['XS', 'XXL']);
    expect(find.text('XS'), findsOneWidget);
    expect(find.text('XXL'), findsOneWidget);
    expect(api.sizeRequests, ['item-1']);
  });

  testWidgets('passes null sizes while they load', (tester) async {
    final gate = Completer<void>();
    await _pump(tester, _FakeApi(sizesGate: gate));
    await tester.pump();
    await tester.pump();
    expect(_view(tester).smalls, isNull);
    gate.complete();
    await tester.pumpAndSettle();
    expect(_view(tester).smalls!.map((size) => size.title), ['S', 'M']);
  });

  testWidgets('passes null sizes and shows an error when they fail', (
    tester,
  ) async {
    await _pump(tester, _FakeApi(failSizes: true));
    await tester.pump();
    await tester.pump();
    await tester.pump();
    expect(_view(tester).smalls, isNull);
    expect(find.text('sizes down'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('tapping a size keeps the choice and shows it', (tester) async {
    await _pump(tester, _FakeApi(sizes: const ['S', 'M']));
    await tester.pumpAndSettle();
    expect(_view(tester).chooseSizeText, 'Choose size');
    expect(_view(tester).selectedSmall, isNull);
    expect(_view(tester).onSmallsTap, isNotNull);

    await tester.tap(find.text('M'));
    await tester.pump();
    expect(_view(tester).selectedSmall, 1);

    _view(tester).onSmallsTap!(0);
    await tester.pump();
    expect(_view(tester).selectedSmall, 0);
    expect(_view(tester).chooseSizeText, 'Choose size');
  });

  testWidgets(
    'shows a localized error and keeps the view when the item fails to load',
    (tester) async {
      await _pump(tester, _FakeApi(failItem: true));
      await tester.pump();
      await tester.pump();
      expect(find.text('boom'), findsOneWidget);
      expect(find.byType(ProductDetailsView), findsOneWidget);
      expect(_view(tester).regularFitSloganText, '');
      await _drain(tester);
    },
  );
}
