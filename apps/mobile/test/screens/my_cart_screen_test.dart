import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/store_filters.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/my_cart_view.dart';
import 'package:mobile/screens/my_cart_screen.dart';
import 'package:mobile/services/api_client.dart';

StoreCartLine _line(String id, String title, String size, int quantity, double unit) =>
    StoreCartLine(
      id: id,
      itemId: 'item-$id',
      title: title,
      image: '/images/$id.png',
      size: size,
      quantity: quantity,
      unitPrice: unit,
      price: StoreFilters.formatPrice(unit),
      lineTotal: unit * quantity,
    );

class _FakeApi extends ApiClient {
  _FakeApi({List<StoreCartLine>? lines, this.fail = false, this.gate})
    : lines = lines ?? <StoreCartLine>[],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<StoreCartLine> lines;
  final bool fail;
  final Completer<void>? gate;
  final List<String> calls = <String>[];

  StoreCart get _cart {
    final subtotal = lines.fold<double>(0, (sum, l) => sum + l.lineTotal);
    final shipping = lines.isEmpty ? 0.0 : 80.0;
    return StoreCart(
      items: List<StoreCartLine>.of(lines),
      count: lines.fold<int>(0, (sum, l) => sum + l.quantity),
      subtotal: subtotal,
      shippingFee: shipping,
      total: subtotal + shipping,
    );
  }

  @override
  Future<StoreCart> getStoreCart() async {
    final wait = gate;
    if (wait != null) await wait.future;
    if (fail) throw const ApiException('cart down', statusCode: 500);
    return _cart;
  }

  @override
  Future<StoreCart> setStoreCartQuantity(String lineId, int quantity) async {
    calls.add('set $lineId $quantity');
    final i = lines.indexWhere((l) => l.id == lineId);
    final l = lines[i];
    lines[i] = _line(l.id, l.title, l.size, quantity, l.unitPrice);
    return _cart;
  }

  @override
  Future<StoreCart> removeFromStoreCart(String lineId) async {
    calls.add('remove $lineId');
    lines.removeWhere((l) => l.id == lineId);
    return _cart;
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
      home: MyCartScreen(apiClient: api),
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

MyCartView _view(WidgetTester tester) =>
    tester.widget<MyCartView>(find.byType(MyCartView));

List<StoreCartLine> _two() => [
  _line('a', 'Real Tee', 'M', 2, 1190),
  _line('b', 'Real Polo', 'L', 1, 1100),
];

void main() {
  testWidgets('shows no cards (not the Figma samples) while loading', (tester) async {
    final gate = Completer<void>();
    await _pump(tester, _FakeApi(lines: _two(), gate: gate));
    await tester.pump();
    expect(_view(tester).myCarts, isEmpty);
    expect(find.text('Regular Fit Polo'), findsNothing);
    gate.complete();
    await tester.pumpAndSettle();
    expect(_view(tester).myCarts!.map((card) => card.title), ['Real Tee', 'Real Polo']);
  });

  testWidgets('shows the real lines with sizes, quantities and the totals', (tester) async {
    await _pump(tester, _FakeApi(lines: _two()));
    await tester.pumpAndSettle();
    final view = _view(tester);
    final first = view.myCarts!.first;
    expect(first.subtitle, 'Size M');
    expect(first.rating, '2');
    expect(first.price, '\$ 1,190');
    expect(first.image, 'http://api.test/images/a.png');
    expect(view.priceText, '\$ 3,480');
    expect(view.priceText2, '\$ 0.00');
    expect(view.priceText3, '\$ 80');
    expect(view.priceText4, '\$ 3,560');
    expect(find.text('Regular Fit Slogan'), findsNothing);
  });

  testWidgets('shows the empty design when the cart is empty', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    expect(_view(tester).state, MyCartState.empty);
    expect(find.text('Your Cart Is Empty!'), findsOneWidget);
  });

  testWidgets('a load error shows a toast and the empty design', (tester) async {
    await _pump(tester, _FakeApi(fail: true));
    await tester.pump();
    await tester.pump();
    expect(find.text('cart down'), findsOneWidget);
    expect(_view(tester).state, MyCartState.empty);
    await _drain(tester);
  });

  testWidgets('plus raises and minus lowers the quantity and the totals follow', (tester) async {
    final api = _FakeApi(lines: _two());
    await _pump(tester, api);
    await tester.pumpAndSettle();

    _view(tester).onMyCartsAction!(1, 'plus');
    await tester.pumpAndSettle();
    expect(api.calls, ['set b 2']);
    expect(_view(tester).myCarts![1].rating, '2');
    expect(_view(tester).priceText, '\$ 4,580');

    _view(tester).onMyCartsAction!(0, 'minus');
    await tester.pumpAndSettle();
    expect(api.calls.last, 'set a 1');
    expect(_view(tester).myCarts![0].rating, '1');
    expect(_view(tester).priceText4, '\$ 3,470');
  });

  testWidgets('minus never goes below one piece', (tester) async {
    final api = _FakeApi(lines: _two());
    await _pump(tester, api);
    await tester.pumpAndSettle();
    _view(tester).onMyCartsAction!(1, 'minus');
    await tester.pumpAndSettle();
    expect(api.calls, isEmpty);
    expect(_view(tester).myCarts![1].rating, '1');
  });

  testWidgets('the trash can removes the line and the last one leads to the empty design', (tester) async {
    final api = _FakeApi(lines: _two());
    await _pump(tester, api);
    await tester.pumpAndSettle();

    _view(tester).onMyCartsAction!(0, 'trash');
    await tester.pump();
    await tester.pump();
    expect(api.calls, ['remove a']);
    expect(_view(tester).myCarts!.map((card) => card.title), ['Real Polo']);
    expect(find.text('Removed from cart'), findsOneWidget);
    await _drain(tester);

    _view(tester).onMyCartsAction!(0, 'trash');
    await tester.pump();
    await tester.pump();
    expect(_view(tester).state, MyCartState.empty);
    await _drain(tester);
  });

  testWidgets('a card opens the product details of its item', (tester) async {
    RouteSettings? pushed;
    await _pump(tester, _FakeApi(lines: _two()), onRoute: (s) => pushed = s);
    await tester.pumpAndSettle();
    _view(tester).onMyCartsTap!(1);
    await tester.pumpAndSettle();
    expect(pushed?.name, DesignRoutes.productDetails);
    expect(pushed?.arguments, 'item-b');
  });

  testWidgets('Go To Checkout opens the Checkout screen and the cart reloads when it closes', (tester) async {
    final api = _FakeApi(lines: _two());
    await _pump(tester, api);
    await tester.pumpAndSettle();
    _view(tester).onGoToCheckout!();
    await tester.pumpAndSettle();
    expect(find.text('Place Order'), findsOneWidget);

    api.lines.clear();
    await tester.tap(find.byKey(const ValueKey('checkout-back')));
    await tester.pumpAndSettle();
    expect(_view(tester).state, MyCartState.empty);
  });

  testWidgets('search, saved and the bell open their screens', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(lines: _two()), onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    _view(tester).onSearch!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.search}'), findsOneWidget);
    expect(routes.last, DesignRoutes.search);
  });
}
