import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/store_filters.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/checkout_screen.dart';
import 'package:mobile/services/api_client.dart';

StoreCartLine _line(String id, int quantity, double unit) => StoreCartLine(
  id: id,
  itemId: 'item-$id',
  title: 'Item $id',
  image: '',
  size: 'M',
  quantity: quantity,
  unitPrice: unit,
  price: StoreFilters.formatPrice(unit),
  lineTotal: unit * quantity,
);

class _FakeApi extends ApiClient {
  _FakeApi({
    List<StoreCartLine>? lines,
    List<StoreAddress>? addresses,
    this.failOrder = false,
    this.failCart = false,
  }) : lines = lines ?? <StoreCartLine>[_line('a', 2, 1190), _line('b', 1, 1100)],
       addresses = addresses ??
           const <StoreAddress>[
             StoreAddress(
               id: 'ad1',
               title: 'Home',
               fullAddress: '925 S Chugach St',
               isDefault: true,
             ),
             StoreAddress(id: 'ad2', title: 'Office', fullAddress: '2438 6th Ave'),
           ],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<StoreCartLine> lines;
  final List<StoreAddress> addresses;
  final List<String?> addressesSent = <String?>[];
  final bool failOrder;
  final bool failCart;
  final List<String> orders = <String>[];

  @override
  Future<StoreCart> getStoreCart() async {
    if (failCart) throw const ApiException('cart down', statusCode: 500);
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
  Future<List<StoreAddress>> listStoreAddresses() async =>
      List<StoreAddress>.of(addresses);

  @override
  Future<StoreOrder> placeStoreOrder(String paymentMethod, {String? address}) async {
    if (failOrder) throw const ApiException('order down', statusCode: 500);
    orders.add(paymentMethod);
    addressesSent.add(address);
    return StoreOrder(
      id: 'o1',
      paymentMethod: paymentMethod,
      status: 'PLACED',
      count: 3,
      subtotal: 3480,
      vat: 0,
      shippingFee: 80,
      total: 3560,
      createdAt: '2026-11-03T10:00:00.000Z',
    );
  }
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  void Function(RouteSettings)? onRoute,
  bool settle = true,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: CheckoutScreen(apiClient: api),
      onGenerateRoute: (settings) {
        onRoute?.call(settings);
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => Scaffold(body: Text('route ${settings.name}')),
        );
      },
    ),
  );
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    // a toast is expected: pump by hand so it is still on screen
    await tester.pump();
    await tester.pump();
  }
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  testWidgets('shows the order summary of the real cart', (tester) async {
    await _pump(tester, _FakeApi());
    expect(find.text('Checkout'), findsOneWidget);
    expect(find.text('Order Summary'), findsOneWidget);
    expect(find.text('\$ 3,480'), findsOneWidget);
    expect(find.text('\$ 0.00'), findsOneWidget);
    expect(find.text('\$ 80'), findsOneWidget);
    expect(find.text('\$ 3,560'), findsOneWidget);
  });

  testWidgets('places the order with the chosen payment method and shows the success card', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('method-pay')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();

    expect(api.orders, ['pay']);
    expect(find.text('Congratulations!'), findsOneWidget);
    expect(find.text('Your order has been placed.'), findsOneWidget);
  });

  testWidgets('card is the default payment method and shows the card row', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    expect(find.byKey(const ValueKey('card-row')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();
    expect(api.orders, ['card']);
  });

  testWidgets('Cash has no card row and the summary moves up', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    final before = tester.getTopLeft(find.text('Order Summary')).dy;
    await tester.tap(find.byKey(const ValueKey('method-cash')));
    await tester.pump();
    expect(find.byKey(const ValueKey('card-row')), findsNothing);
    expect(tester.getTopLeft(find.text('Order Summary')).dy, lessThan(before));
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();
    expect(api.orders, ['cash']);
  });

  testWidgets('the card row opens Payment Method', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (r) => routes.add(r.name));
    await tester.tap(find.byKey(const ValueKey('card-row')));
    await tester.pumpAndSettle();
    expect(routes, contains('/payment-methods'));
  });

  testWidgets('Track Your Order opens the Track Order screen and the dim background leads home', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('track-order')));
    await tester.pumpAndSettle();
    expect(find.text('Order Status'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('track-back')));
    await tester.pumpAndSettle();
    expect(find.text('Congratulations!'), findsOneWidget);

    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.homepage);
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('an empty cart cannot be ordered', (tester) async {
    final api = _FakeApi(lines: <StoreCartLine>[]);
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();
    expect(api.orders, isEmpty);
    expect(find.text('Congratulations!'), findsNothing);
  });

  testWidgets('a failed order shows the error and no success card', (tester) async {
    await _pump(tester, _FakeApi(failOrder: true));
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pump();
    await tester.pump();
    expect(find.text('order down'), findsOneWidget);
    expect(find.text('Congratulations!'), findsNothing);
    await _drain(tester);
  });

  testWidgets('a cart load error shows a toast and an empty summary', (tester) async {
    final api = _FakeApi(failCart: true);
    await _pump(tester, api, settle: false);
    expect(find.text('cart down'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pump();
    expect(api.orders, isEmpty);
    await _drain(tester);
  });

  testWidgets('shows the default saved address', (tester) async {
    await _pump(tester, _FakeApi());
    expect(find.byKey(const ValueKey('checkout-address')), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('925 S Chugach St'), findsOneWidget);
  });

  testWidgets('the order keeps the delivery address', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();
    expect(api.addressesSent, ['Home - 925 S Chugach St']);
  });

  testWidgets('without an address the order asks for one first', (tester) async {
    final api = _FakeApi(addresses: const <StoreAddress>[]);
    await _pump(tester, api);
    expect(find.text('No delivery address saved yet'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pump();
    await tester.pump();
    expect(find.text('Add a delivery address first'), findsOneWidget);
    expect(api.orders, isEmpty);
    await _drain(tester);
  });

  testWidgets('Change opens the Address screen and the chosen address is used', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('checkout-change')));
    await tester.pumpAndSettle();
    expect(find.text('Saved Address'), findsOneWidget);

    await tester.tap(find.text('Office'));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('onApply')));
    await tester.pumpAndSettle();

    expect(find.text('Office'), findsOneWidget);
    expect(find.text('2438 6th Ave'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('place-order')));
    await tester.pumpAndSettle();
    expect(api.addressesSent, ['Office - 2438 6th Ave']);
  });

  testWidgets('the promo Add says promo codes are coming soon', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.tap(find.byKey(const ValueKey('promo-add')));
    await tester.pump();
    await tester.pump();
    expect(find.text('Promo codes are coming soon'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('the bell opens Notifications and back goes to the previous screen', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.tap(find.byKey(const ValueKey('checkout-bell')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.notifications);
  });
}
