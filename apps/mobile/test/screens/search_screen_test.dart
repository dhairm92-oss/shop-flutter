import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/search_view.dart';
import 'package:mobile/screens/search_screen.dart';
import 'package:mobile/services/api_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

StoreItem _item(String id, String title, {String category = 'Tshirts'}) {
  return StoreItem(
    id: id,
    regularFitSlogan: title,
    price: '\$ 1,190',
    image: '/images/$id.png',
    category: category,
    createdAt: '2026-01-01T00:00:00.000Z',
  );
}

class _FakeApi extends ApiClient {
  _FakeApi({List<StoreItem>? items, this.fail = false})
    : items = items ?? <StoreItem>[],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<StoreItem> items;
  final bool fail;
  final List<String?> queries = <String?>[];

  /// Answers with every item, whatever was asked: the screen must filter on the device too.
  @override
  Future<List<StoreItem>> listStoreItems({String? q, String? category}) async {
    queries.add(q);
    if (fail) throw const ApiException('search down', statusCode: 500);
    return List<StoreItem>.of(items);
  }
}

const Duration _debounce = Duration(milliseconds: 10);

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  void Function(RouteSettings)? onRoute,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: SearchScreen(apiClient: api, debounce: _debounce),
      onGenerateRoute: (settings) {
        onRoute?.call(settings);
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => Scaffold(body: Text('route ${settings.name}')),
        );
      },
    ),
  );
  await tester.pumpAndSettle();
}

/// Types [text] and lets the pause and the answer pass.
Future<void> _type(WidgetTester tester, String text) async {
  await tester.enterText(find.byType(TextField), text);
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 30));
  await tester.pumpAndSettle();
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

SearchView _view(WidgetTester tester) =>
    tester.widget<SearchView>(find.byType(SearchView));

Future<List<String>> _stored() async {
  final prefs = await SharedPreferences.getInstance();
  return prefs.getStringList(recentSearchesKey) ?? <String>[];
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues(<String, Object>{}));

  group('recent searches list rules', () {
    test('newest first, without copies in any letter case, at most 6', () {
      expect(addRecentSearch(<String>[], '  Hoodie  '), ['Hoodie']);
      expect(addRecentSearch(['Hoodie', 'Jeans'], 'jeans'), ['jeans', 'Hoodie']);
      expect(addRecentSearch(['a', 'b', 'c', 'd', 'e', 'f'], 'g'), [
        'g',
        'a',
        'b',
        'c',
        'd',
        'e',
      ]);
      expect(addRecentSearch(['a'], '   '), ['a']);
    });

    test('a product matches by name or category, any letter case', () {
      final tee = _item('1', 'Regular Fit Black');
      expect(itemMatchesQuery(tee, 'black'), isTrue);
      expect(itemMatchesQuery(tee, 'TSHIRT'), isTrue);
      expect(itemMatchesQuery(tee, 'polo'), isFalse);
      expect(itemMatchesQuery(tee, '  '), isFalse);
    });
  });

  testWidgets('an empty phone shows no recent searches and no Figma examples', (tester) async {
    await _pump(tester, _FakeApi());
    expect(find.text('Recent Searches'), findsNothing);
    expect(find.text('Clear all'), findsNothing);
    expect(find.text('Casual clothes'), findsNothing);
    expect(find.text('Nike shoes black'), findsNothing);
    expect(find.text('Search for clothes...'), findsWidgets);
  });

  testWidgets('shows the recent searches saved on this phone', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie', 'Jeans'],
    });
    await _pump(tester, _FakeApi());
    expect(find.text('Recent Searches'), findsOneWidget);
    expect(find.text('Clear all'), findsOneWidget);
    expect(find.text('Hoodie'), findsOneWidget);
    expect(find.text('Jeans'), findsOneWidget);
    expect(find.text('Casual clothes'), findsNothing);
  });

  testWidgets('typing shows the real matching products and hides the recent searches', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie'],
    });
    final api = _FakeApi(items: [_item('a', 'Regular Fit Black'), _item('b', 'Regular Fit Polo')]);
    await _pump(tester, api);
    await _type(tester, 'regular');
    expect(api.queries, ['regular']);
    expect(find.text('Regular Fit Black'), findsOneWidget);
    expect(find.text('Regular Fit Polo'), findsOneWidget);
    expect(find.text('\$ 1,190'), findsNWidgets(2));
    expect(find.text('Recent Searches'), findsNothing);
    expect(find.text('Hoodie'), findsNothing);
    expect(_view(tester).results!.first.image, 'http://api.test/images/a.png');
  });

  testWidgets('products that do not match the text are filtered out on the device', (tester) async {
    final api = _FakeApi(items: [_item('a', 'Regular Fit Black'), _item('b', 'Regular Fit Polo')]);
    await _pump(tester, api);
    await _type(tester, 'polo');
    expect(find.text('Regular Fit Polo'), findsOneWidget);
    expect(find.text('Regular Fit Black'), findsNothing);
  });

  testWidgets('shows "No Results Found!" when nothing matches', (tester) async {
    await _pump(tester, _FakeApi(items: [_item('a', 'Regular Fit Black')]));
    await _type(tester, 'zzz');
    expect(find.text('No Results Found!'), findsOneWidget);
    expect(find.text('Try a similar word or something more general.'), findsOneWidget);
    expect(find.byKey(const ValueKey('no-results-icon')), findsOneWidget);
  });

  testWidgets('shows nothing while the first answer is on its way', (tester) async {
    await _pump(tester, _FakeApi(items: [_item('a', 'Regular Fit Black')]));
    await tester.enterText(find.byType(TextField), 'reg');
    await tester.pump();
    expect(_view(tester).resultsLoading, isTrue);
    expect(find.text('No Results Found!'), findsNothing);
    await tester.pump(const Duration(milliseconds: 30));
    await tester.pumpAndSettle();
    expect(find.text('Regular Fit Black'), findsOneWidget);
  });

  testWidgets('clearing the field brings the recent searches back', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie'],
    });
    await _pump(tester, _FakeApi(items: [_item('a', 'Regular Fit Black')]));
    await _type(tester, 'reg');
    expect(find.text('Hoodie'), findsNothing);
    await _type(tester, '');
    expect(find.text('Hoodie'), findsOneWidget);
    expect(find.text('Regular Fit Black'), findsNothing);
  });

  testWidgets('a search error shows a toast', (tester) async {
    await _pump(tester, _FakeApi(fail: true));
    // no pumpAndSettle here: it would run on until the toast has left again
    await tester.enterText(find.byType(TextField), 'reg');
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 30));
    await tester.pump();
    expect(find.text('search down'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('submitting saves the search, newest first, once', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie', 'Polo'],
    });
    await _pump(tester, _FakeApi(items: [_item('a', 'Regular Fit Polo')]));
    await tester.enterText(find.byType(TextField), 'polo');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(await _stored(), ['polo', 'Hoodie']);
  });

  testWidgets('opening a result opens its details and saves the search', (tester) async {
    RouteSettings? opened;
    await _pump(
      tester,
      _FakeApi(items: [_item('a', 'Regular Fit Black')]),
      onRoute: (settings) => opened = settings,
    );
    await _type(tester, 'black');
    await tester.tap(find.byKey(const ValueKey('result-0')));
    await tester.pumpAndSettle();
    expect(opened?.name, DesignRoutes.productDetails);
    expect(opened?.arguments, 'a');
    expect(await _stored(), ['black']);
  });

  testWidgets('tapping a recent search fills the field and searches it', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie', 'Polo'],
    });
    final api = _FakeApi(items: [_item('a', 'Regular Fit Polo')]);
    await _pump(tester, api);
    await tester.tap(find.text('Polo'));
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(find.byType(TextField)).controller!.text, 'Polo');
    expect(api.queries, ['Polo']);
    expect(find.text('Regular Fit Polo'), findsOneWidget);
    expect(await _stored(), ['Polo', 'Hoodie']);
  });

  testWidgets('the X removes one recent search and Clear all removes them all', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{
      recentSearchesKey: <String>['Hoodie', 'Polo'],
    });
    await _pump(tester, _FakeApi());
    await tester.tap(find.byKey(const ValueKey('recent-remove-0')));
    await tester.pumpAndSettle();
    expect(find.text('Hoodie'), findsNothing);
    expect(find.text('Polo'), findsOneWidget);
    expect(await _stored(), ['Polo']);

    await tester.tap(find.byKey(const ValueKey('onClearAll')));
    await tester.pumpAndSettle();
    expect(find.text('Polo'), findsNothing);
    expect(find.text('Recent Searches'), findsNothing);
    expect(await _stored(), isEmpty);
  });

  testWidgets('back opens Home when there is nothing to go back to', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.notifications}'), findsOneWidget);
  });

  testWidgets('the mic says Coming soon', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.tap(find.byKey(const ValueKey('onMic')));
    await tester.pump();
    await tester.pump();
    expect(find.text('Coming soon'), findsOneWidget);
    await _drain(tester);
  });
}
