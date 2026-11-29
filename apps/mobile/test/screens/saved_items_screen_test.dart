import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/saved_items_empty_view.dart';
import 'package:mobile/design/screens/saved_items_view.dart';
import 'package:mobile/screens/saved_items_screen.dart';
import 'package:mobile/services/api_client.dart';

Map<String, dynamic> _item(String id, String title) => <String, dynamic>{
  'id': id,
  'regularFitSlogan': title,
  'price': '\$ 1,190',
  'image': '/images/$id.png',
  'imageUrl': '/images/$id.png',
  'category': 'Tshirts',
  'createdAt': '2026-01-01T00:00:00.000Z',
};

class _FakeApi extends ApiClient {
  _FakeApi({List<Map<String, dynamic>>? favorites, this.fail = false, this.gate})
    : favorites = favorites ?? <Map<String, dynamic>>[],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<Map<String, dynamic>> favorites;
  final bool fail;
  final Completer<void>? gate;
  final List<String> toggled = <String>[];

  @override
  Future<List<Map<String, dynamic>>> listStoreFavorites() async {
    final wait = gate;
    if (wait != null) await wait.future;
    if (fail) throw const ApiException('favourites down', statusCode: 500);
    return List<Map<String, dynamic>>.of(favorites);
  }

  @override
  Future<Map<String, dynamic>> toggleStoreFavorite(String itemId) async {
    toggled.add(itemId);
    favorites.removeWhere((entry) => entry['id'] == itemId);
    return <String, dynamic>{'favorited': false, 'itemId': itemId};
  }
}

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
      home: SavedItemsScreen(apiClient: api),
      onGenerateRoute: (settings) {
        onRoute?.call(settings);
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => Scaffold(body: Text('route ${settings.name}')),
        );
      },
    ),
  );
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

SavedItemsView _view(WidgetTester tester) =>
    tester.widget<SavedItemsView>(find.byType(SavedItemsView));

void main() {
  testWidgets('shows no cards (not the Figma samples) while loading', (tester) async {
    final gate = Completer<void>();
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')], gate: gate));
    await tester.pump();
    expect(_view(tester).saveds, isEmpty);
    expect(find.text('Regular Fit Polo'), findsNothing);
    gate.complete();
    await tester.pumpAndSettle();
    expect(_view(tester).saveds!.map((card) => card.title), ['Real Tee']);
  });

  testWidgets('shows the real favourites with filled hearts and resolved images', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee'), _item('b', 'Real Polo')]));
    await tester.pumpAndSettle();
    final view = _view(tester);
    expect(view.saveds!.map((card) => card.title), ['Real Tee', 'Real Polo']);
    expect(view.saveds!.first.image, 'http://api.test/images/a.png');
    expect(view.savedsHearts, {0, 1});
    expect(find.text('Real Tee'), findsOneWidget);
    expect(find.text('Regular Fit Slogan'), findsNothing);
  });

  testWidgets('shows the empty design when nothing is saved', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    expect(find.byType(SavedItemsEmptyView), findsOneWidget);
    expect(find.byType(SavedItemsView), findsNothing);
    expect(find.text('No Saved Items!'), findsOneWidget);
  });

  testWidgets('a load error shows a toast and the empty design', (tester) async {
    await _pump(tester, _FakeApi(fail: true));
    await tester.pump();
    await tester.pump();
    expect(find.text('favourites down'), findsOneWidget);
    expect(find.byType(SavedItemsEmptyView), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('the heart removes the item and the last one leads to the empty design', (tester) async {
    final api = _FakeApi(favorites: [_item('a', 'Real Tee'), _item('b', 'Real Polo')]);
    await _pump(tester, api);
    await tester.pumpAndSettle();

    _view(tester).onSavedsAction!(0, 'heart');
    await tester.pump();
    await tester.pump();
    expect(api.toggled, ['a']);
    expect(_view(tester).saveds!.map((card) => card.title), ['Real Polo']);
    expect(find.text('Removed from saved items'), findsOneWidget);
    // a removal shows the X mark, not the green check
    expect(find.byKey(const ValueKey('removed-mark')), findsOneWidget);
    await _drain(tester);

    _view(tester).onSavedsAction!(0, 'heart');
    await tester.pump();
    await tester.pump();
    expect(find.byType(SavedItemsEmptyView), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('tapping a card opens its details', (tester) async {
    RouteSettings? opened;
    await _pump(
      tester,
      _FakeApi(favorites: [_item('a', 'Real Tee')]),
      onRoute: (settings) => opened = settings,
    );
    await tester.pumpAndSettle();
    _view(tester).onSavedsTap!(0);
    await tester.pumpAndSettle();
    expect(opened?.name, DesignRoutes.productDetails);
    expect(opened?.arguments, 'a');
  });

  testWidgets('back opens Home when there is nothing to go back to', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the Home tab opens the Homepage', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    _view(tester).onHome!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the animated bar: Home and Search open their screens after the motion', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('tab-search')));
    await tester.pump(const Duration(milliseconds: 300));
    // the screen change has started; let its transition finish
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.search}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Search tab opens the Search screen', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    _view(tester).onSearch!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.search}'), findsOneWidget);
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    _view(tester).onBell!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.notifications}'), findsOneWidget);
  });

  testWidgets('Cart opens My Cart', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    _view(tester).onCart!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.myCart}'), findsOneWidget);
  });

  testWidgets('Account opens the Account screen', (tester) async {
    await _pump(tester, _FakeApi(favorites: [_item('a', 'Real Tee')]));
    await tester.pumpAndSettle();
    _view(tester).onAccount!();
    await tester.pumpAndSettle();
    expect(find.text('route ${AppRoutes.account}'), findsOneWidget);
  });
}
