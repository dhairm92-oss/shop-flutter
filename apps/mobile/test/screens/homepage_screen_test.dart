import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/homepage_view.dart';
import 'package:mobile/screens/homepage_screen.dart';
import 'package:mobile/services/api_client.dart';

class _FakeApiClient extends ApiClient {
  _FakeApiClient({
    this.items = _all,
    this.categories = _categories,
    this.categoriesFail = false,
  }) : super(
        baseUrl: 'http://api.test',
        deviceIdProvider: () async => 'device-test',
      );

  final List<StoreItem> items;
  final List<CatalogCategory> categories;
  final bool categoriesFail;
  int categoryCalls = 0;
  final Set<String> favorites = <String>{};

  /// Custom names on purpose: the pills must come from the API, not from the code.
  static const List<CatalogCategory> _categories = [
    CatalogCategory(id: 'c1', nameAr: 'قمصان كتان', nameEn: 'Linen Shirts'),
    CatalogCategory(id: 'c2', nameAr: 'جينز واسع', nameEn: 'Wide Jeans'),
    CatalogCategory(id: 'c3', nameAr: 'أحذية رياضية', nameEn: 'Sneakers'),
  ];
  final List<String> toggled = [];
  List<WebProduct> web = const [];
  int webCalls = 0;

  @override
  Future<WebSearchResults> searchWebProducts(String q, {String lang = 'en'}) async {
    webCalls++;
    return WebSearchResults(results: web);
  }

  static const List<StoreItem> _all = [
    StoreItem(
      id: '1',
      regularFitSlogan: 'Alpha Tee',
      price: '\$ 10',
      image: '',
      category: 'Linen Shirts',
      createdAt: '2026-01-01',
    ),
    StoreItem(
      id: '2',
      regularFitSlogan: 'Beta Jeans',
      price: '\$ 20',
      image: '',
      category: 'Wide Jeans',
      createdAt: '2026-01-02',
    ),
  ];

  @override
  Future<List<StoreItem>> listStoreItems({String? q, String? category}) async =>
      items;

  @override
  Future<List<CatalogCategory>> listCategories() async {
    categoryCalls++;
    if (categoriesFail) {
      throw const ApiException('Unable to reach the server.');
    }
    return categories;
  }

  @override
  Future<List<Map<String, dynamic>>> listStoreFavorites() async => [
    for (final id in favorites) <String, dynamic>{'itemId': id},
  ];

  @override
  Future<Map<String, dynamic>> toggleStoreFavorite(String itemId) async {
    toggled.add(itemId);
    if (!favorites.remove(itemId)) favorites.add(itemId);
    return <String, dynamic>{};
  }

  /// Sizes per item id, for the Size filter.
  final Map<String, List<String>> sizes = {
    '1': ['S', 'M'],
    '2': ['L'],
  };

  @override
  Future<List<StoreItemSize>> listItemSizes(String itemId) async => [
    for (final title in sizes[itemId] ?? const <String>[])
      StoreItemSize(id: '$itemId-$title', itemId: itemId, title: title),
  ];

  @override
  Future<StoreItem> getStoreItem(String id) async =>
      items.firstWhere((item) => item.id == id);
}

HomepageView _view(WidgetTester tester) =>
    tester.widget<HomepageView>(find.byType(HomepageView));

Future<void> _pumpScreen(WidgetTester tester, _FakeApiClient api) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(MaterialApp(home: HomepageScreen(apiClient: api)));
  await tester.pumpAndSettle();
}

Future<void> _pumpScreenLocalized(
  WidgetTester tester,
  _FakeApiClient api,
  Locale locale,
) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      locale: locale,
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: HomepageScreen(apiClient: api),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('starts on All and shows both cards', (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    expect(_view(tester).selectedChip, 0);
    expect(_view(tester).homepages?.length, 2);
    expect(find.text('Alpha Tee'), findsOneWidget);
    expect(find.text('Beta Jeans'), findsOneWidget);
    expect(find.text('No products in this category yet'), findsNothing);
  });

  testWidgets('selecting a category chip filters the products', (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onChipSelect!(2);
    await tester.pumpAndSettle();

    expect(_view(tester).selectedChip, 2);
    expect(find.text('Beta Jeans'), findsOneWidget);
    expect(find.text('Alpha Tee'), findsNothing);

    _view(tester).onChipSelect!(1);
    await tester.pumpAndSettle();

    expect(find.text('Alpha Tee'), findsOneWidget);
    expect(find.text('Beta Jeans'), findsNothing);
  });

  testWidgets('the All index shows every product again', (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onChipSelect!(1);
    await tester.pumpAndSettle();
    expect(find.text('Beta Jeans'), findsNothing);

    _view(tester).onChipSelect!(0);
    await tester.pumpAndSettle();

    expect(_view(tester).selectedChip, 0);
    expect(find.text('Alpha Tee'), findsOneWidget);
    expect(find.text('Beta Jeans'), findsOneWidget);
  });

  testWidgets('tapping a heart toggles the favourite and updates the hearts', (
    tester,
  ) async {
    final api = _FakeApiClient();
    await _pumpScreen(tester, api);

    expect(_view(tester).homepagesHearts, isEmpty);

    _view(tester).onHomepagesAction!(1, 'heart');
    await tester.pumpAndSettle();

    expect(api.toggled, ['2']);
    expect(_view(tester).homepagesHearts, {1});

    _view(tester).onHomepagesAction!(1, 'heart');
    await tester.pumpAndSettle();

    expect(api.toggled, ['2', '2']);
    expect(_view(tester).homepagesHearts, isEmpty);
  });

  testWidgets('hearts follow the filtered list indexes', (tester) async {
    final api = _FakeApiClient()..favorites.add('2');
    await _pumpScreen(tester, api);

    expect(_view(tester).homepagesHearts, {1});

    _view(tester).onChipSelect!(2);
    await tester.pumpAndSettle();

    expect(_view(tester).homepagesHearts, {0});
  });

  testWidgets('card images resolve a relative path against the API base URL', (
    tester,
  ) async {
    final api = _FakeApiClient(
      items: const [
        StoreItem(
          id: '3',
          regularFitSlogan: 'Gamma Tee',
          price: '\$ 30',
          image: '/images/gamma.png',
          category: 'Linen Shirts',
          createdAt: '2026-01-03',
        ),
      ],
    );
    await _pumpScreen(tester, api);

    final cards = _view(tester).homepages;
    expect(cards, isNotNull);
    expect(cards!.single.image, 'http://api.test/images/gamma.png');
  });

  testWidgets('card images keep absolute URLs and empty images as they are', (
    tester,
  ) async {
    final api = _FakeApiClient(
      items: const [
        StoreItem(
          id: '4',
          regularFitSlogan: 'Absolute Tee',
          price: '\$ 40',
          image: 'https://cdn.example.com/tee.png',
          category: 'Linen Shirts',
          createdAt: '2026-01-04',
        ),
        StoreItem(
          id: '5',
          regularFitSlogan: 'Empty Tee',
          price: '\$ 50',
          image: '',
          category: 'Linen Shirts',
          createdAt: '2026-01-05',
        ),
      ],
    );
    await _pumpScreen(tester, api);

    final cards = _view(tester).homepages;
    expect(cards, isNotNull);
    expect(cards![0].image, 'https://cdn.example.com/tee.png');
    expect(cards[1].image, '');
  });

  testWidgets('tapping a card opens Product Details with the item id', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('details page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Beta Jeans'));
    await tester.pumpAndSettle();

    expect(pushed?.name, DesignRoutes.productDetails);
    expect(pushed?.arguments, '2');
    expect(find.text('details page'), findsOneWidget);
    expect(find.byType(BottomSheet), findsNothing);
  });

  testWidgets('an empty category shows the centered empty message', (
    tester,
  ) async {
    await _pumpScreen(tester, _FakeApiClient());

    expect(find.text('No products in this category yet'), findsNothing);

    _view(tester).onChipSelect!(3);
    await tester.pumpAndSettle();

    expect(find.text('No products in this category yet'), findsOneWidget);
    expect(find.text('لا توجد منتجات في هذا القسم بعد'), findsNothing);
  });

  testWidgets('the empty message disappears when products are shown again', (
    tester,
  ) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onChipSelect!(3);
    await tester.pumpAndSettle();
    expect(find.text('No products in this category yet'), findsOneWidget);

    _view(tester).onChipSelect!(1);
    await tester.pumpAndSettle();

    expect(find.text('No products in this category yet'), findsNothing);
    expect(find.text('Alpha Tee'), findsOneWidget);
  });

  testWidgets('the empty-category message is Arabic in Arabic', (tester) async {
    await _pumpScreenLocalized(tester, _FakeApiClient(), const Locale('ar'));

    _view(tester).onChipSelect!(3);
    await tester.pumpAndSettle();

    expect(find.text('لا توجد منتجات في هذا القسم بعد'), findsOneWidget);
    expect(find.text('No products in this category yet'), findsNothing);
  });

  testWidgets('builds the pills from the categories API with All first', (
    tester,
  ) async {
    final api = _FakeApiClient();
    await _pumpScreen(tester, api);

    expect(api.categoryCalls, 1);
    expect(_view(tester).chipLabels, [
      'All',
      'Linen Shirts',
      'Wide Jeans',
      'Sneakers',
    ]);
    expect(find.text('Linen Shirts'), findsOneWidget);
    expect(find.text('Tshirts'), findsNothing);
    expect(find.text('Hoodie'), findsNothing);
  });

  testWidgets('pill labels use the shop names and the translated design texts on an Arabic phone', (
    tester,
  ) async {
    await _pumpScreenLocalized(tester, _FakeApiClient(), const Locale('ar'));

    expect(_view(tester).chipLabels, [
      'الكل',
      'قمصان كتان',
      'جينز واسع',
      'أحذية رياضية',
    ]);
    // the pills now follow the phone's language: the shop's Arabic category names show on an Arabic phone
    expect(find.text('All'), findsNothing);
    expect(find.text('الكل'), findsOneWidget);
    expect(find.text('قمصان كتان'), findsOneWidget);
  });

  testWidgets('a category without an English name falls back to its Arabic name', (
    tester,
  ) async {
    final api = _FakeApiClient(
      categories: const [
        CatalogCategory(id: 'c7', nameAr: 'عبايات', nameEn: ''),
      ],
    );
    await _pumpScreenLocalized(tester, api, const Locale('ar'));

    expect(_view(tester).chipLabels, ['الكل', 'عبايات']);
  });

  testWidgets('tapping a pill filters and keeps the index after a search', (
    tester,
  ) async {
    await _pumpScreen(tester, _FakeApiClient());

    await tester.tap(find.byKey(const ValueKey('chip-2')));
    await tester.pumpAndSettle();

    expect(_view(tester).selectedChip, 2);
    expect(find.text('Beta Jeans'), findsOneWidget);
    expect(find.text('Alpha Tee'), findsNothing);

    _view(tester).onFieldChange!('jea');
    await tester.pumpAndSettle();

    expect(_view(tester).selectedChip, 2);
    expect(find.text('Beta Jeans'), findsOneWidget);
    expect(find.text('Alpha Tee'), findsNothing);
  });

  testWidgets('an item named by the Arabic category name matches its pill', (
    tester,
  ) async {
    final api = _FakeApiClient(
      categories: const [
        CatalogCategory(id: 'c9', nameAr: 'عبايات', nameEn: ''),
      ],
      items: const [
        StoreItem(
          id: '9',
          regularFitSlogan: 'Black Abaya',
          price: '\$ 90',
          image: '',
          category: 'عبايات',
          createdAt: '2026-01-09',
        ),
        StoreItem(
          id: '10',
          regularFitSlogan: 'Other Tee',
          price: '\$ 15',
          image: '',
          category: 'Linen Shirts',
          createdAt: '2026-01-10',
        ),
      ],
    );
    await _pumpScreen(tester, api);

    expect(_view(tester).chipLabels, ['All', 'عبايات']);
    _view(tester).onChipSelect!(1);
    await tester.pumpAndSettle();

    expect(find.text('Black Abaya'), findsOneWidget);
    expect(find.text('Other Tee'), findsNothing);
  });

  testWidgets('without categories only All is shown and every product stays', (
    tester,
  ) async {
    await _pumpScreen(tester, _FakeApiClient(categoriesFail: true));

    expect(_view(tester).chipLabels, ['All']);
    expect(find.text('Alpha Tee'), findsOneWidget);
    expect(find.text('Beta Jeans'), findsOneWidget);

    _view(tester).onChipSelect!(1);
    await tester.pumpAndSettle();
    expect(_view(tester).selectedChip, 0);
  });

  testWidgets('Cart opens My Cart', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('next page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    _view(tester).onCart!();
    await tester.pumpAndSettle();
    expect(pushed?.name, DesignRoutes.myCart);
  });

  testWidgets('Account opens the Account screen', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('next page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    _view(tester).onAccount!();
    await tester.pumpAndSettle();
    expect(pushed?.name, AppRoutes.account);
  });

  test('categories follow the Figma order: Tshirts, Jeans, Shoes, Hoodie, then the rest', () {
    CatalogCategory c(String name) =>
        CatalogCategory(id: name, nameAr: name, nameEn: name, slug: name.toLowerCase());
    final sorted = sortCategoriesLikeDesign([
      c('Hoodie'),
      c('Shoes'),
      c('Jeans'),
      c('Tshirts'),
      c('Perfumes'),
      c('Caps'),
    ]);
    expect(sorted.map((x) => x.nameEn), ['Tshirts', 'Jeans', 'Shoes', 'Hoodie', 'Perfumes', 'Caps']);
  });

  testWidgets('the Saved tab opens the Saved Items screen', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('saved page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    _view(tester).onSaved!();
    await tester.pumpAndSettle();

    expect(pushed?.name, DesignRoutes.savedItems);
    expect(find.text('saved page'), findsOneWidget);
  });

  testWidgets('the Search tab opens the Search screen', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('search page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    _view(tester).onSearch!();
    await tester.pumpAndSettle();

    expect(pushed?.name, DesignRoutes.search);
    expect(find.text('search page'), findsOneWidget);
  });

  testWidgets('the animated bar opens Saved after its motion', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('saved page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('tab-saved')));
    await tester.pump(const Duration(milliseconds: 10));
    expect(pushed, isNull);
    await tester.pump(const Duration(milliseconds: 300));
    expect(pushed?.name, DesignRoutes.savedItems);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the animated bar opens Search', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('search page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('tab-search')));
    await tester.pump(const Duration(milliseconds: 300));
    expect(pushed?.name, DesignRoutes.search);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    RouteSettings? pushed;
    await tester.pumpWidget(
      MaterialApp(
        home: HomepageScreen(apiClient: _FakeApiClient()),
        onGenerateRoute: (settings) {
          pushed = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('notifications page')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    _view(tester).onBell!();
    await tester.pumpAndSettle();

    expect(pushed?.name, DesignRoutes.notifications);
    expect(find.text('notifications page'), findsOneWidget);
  });
  testWidgets('the filter button opens the Filters sheet and X closes it',
      (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onButton24!();
    await tester.pumpAndSettle();
    expect(find.text('Filters'), findsOneWidget);
    expect(find.text('Apply Filters'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('filters-close')));
    await tester.pumpAndSettle();
    expect(find.text('Filters'), findsNothing);
    expect(find.text('Alpha Tee'), findsOneWidget);
    expect(find.text('Beta Jeans'), findsOneWidget);
    expect(find.byKey(const ValueKey('filters-active-dot')), findsNothing);
  });

  testWidgets('Price: High - Low reorders the Homepage list', (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onButton24!();
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('sort-priceHighLow')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('sort-priceHighLow')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('apply-filters')));
    await tester.pumpAndSettle();

    expect(_view(tester).homepages?.first.title, 'Beta Jeans');
    expect(find.byKey(const ValueKey('filters-active-dot')), findsOneWidget);
  });

  testWidgets('a size filter keeps only the items that have that size',
      (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onButton24!();
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('size-row')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('size-L')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('size-L')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('apply-filters')));
    await tester.pumpAndSettle();

    expect(_view(tester).homepages?.length, 1);
    expect(_view(tester).homepages?.first.title, 'Beta Jeans');
  });

  testWidgets('filters combine with the category chips', (tester) async {
    await _pumpScreen(tester, _FakeApiClient());

    _view(tester).onButton24!();
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('size-row')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(const ValueKey('size-L')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('size-L')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('apply-filters')));
    await tester.pumpAndSettle();

    _view(tester).onChipSelect!(1); // Linen Shirts: only Alpha Tee, which has no size L
    await tester.pumpAndSettle();
    expect(_view(tester).homepages?.length, 0);
    expect(find.text('No products match these filters'), findsOneWidget);
  });

  testWidgets('typing in the search also shows products found on the internet after ours', (tester) async {
    final api = _FakeApiClient()
      ..web = const [
        WebProduct(id: 'w1', title: 'Web Sneaker', price: '\$ 90', image: '', store: 'Nike', url: 'https://nike.test/p', category: 'shoes'),
      ];
    await _pumpScreen(tester, api);
    expect(_view(tester).homepages?.length, 2);

    await tester.enterText(find.byType(TextField).first, 'shoes');
    await tester.pump(const Duration(milliseconds: 900));
    await tester.pumpAndSettle();

    expect(api.webCalls, 1);
    final cards = _view(tester).homepages!;
    expect(cards.length, 3);
    expect(cards.last.title, 'Web Sneaker');
    expect(cards.last.price, '\$ 90 · Nike');
  });
}
