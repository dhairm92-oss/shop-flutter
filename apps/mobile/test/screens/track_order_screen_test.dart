import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/track_order_view.dart';
import 'package:mobile/screens/track_order_screen.dart';
import 'package:mobile/screens/track_map.dart';
import 'package:mobile/services/api_client.dart';

StoreOrder _order(
  String status, {
  String address = 'Home - 925 S Chugach St',
  String courierName = '',
  String courierPhone = '',
  double? destLat,
  double? destLng,
  double? courierLat,
  double? courierLng,
}) => StoreOrder(
  id: 'o1',
  paymentMethod: 'cash',
  status: status,
  count: 1,
  subtotal: 1190,
  vat: 0,
  shippingFee: 80,
  total: 1270,
  createdAt: DateTime(2026, 11, 3, 12).toUtc().toIso8601String(),
  address: address,
  courierName: courierName,
  courierPhone: courierPhone,
  destLat: destLat,
  destLng: destLng,
  courierLat: courierLat,
  courierLng: courierLng,
);

class _FakeApi extends ApiClient {
  _FakeApi(this.orders) : super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  List<StoreOrder> orders;
  int listCalls = 0;

  @override
  Future<List<StoreOrder>> listStoreOrders() async {
    listCalls++;
    return List<StoreOrder>.of(orders);
  }
}

Future<void> _pump(
  WidgetTester tester,
  StoreOrder order, {
  void Function(RouteSettings)? onRoute,
  ApiClient? api,
  Duration? pollInterval,
  Future<bool> Function(Uri uri)? dial,
  TrackMapBuilder? mapBuilder,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: TrackOrderScreen(order: order, apiClient: api, pollInterval: pollInterval, dial: dial, mapBuilder: mapBuilder),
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

TrackOrderView _view(WidgetTester tester) => tester.widget<TrackOrderView>(find.byType(TrackOrderView));

List<bool> _done(WidgetTester tester) => _view(tester).steps.map((s) => s.done).toList();

/// A stand-in map that shows where the pin and the courier are, as text.
Widget _fakeMap(BuildContext context, LatLng destination, LatLng? courier) =>
    Text('map ${destination.latitude},${destination.longitude} courier ${courier?.latitude},${courier?.longitude}');

void main() {
  test('the route starts at its first point and ends at the pin', () {
    expect(TrackOrderView.pointAt(0), TrackOrderView.route.first);
    expect(TrackOrderView.pointAt(1), TrackOrderView.route.last);
    final middle = TrackOrderView.pointAt(0.5);
    expect(middle.dy, inInclusiveRange(170, 355));
  });

  test('every status maps to its step', () {
    expect(TrackOrderScreen.stepOf('PLACED'), 0);
    expect(TrackOrderScreen.stepOf('PACKING'), 0);
    expect(TrackOrderScreen.stepOf('PICKED'), 1);
    expect(TrackOrderScreen.stepOf('IN_TRANSIT'), 2);
    expect(TrackOrderScreen.stepOf('DELIVERED'), 3);
  });

  testWidgets('an order in transit has three steps done and the truck on the road', (tester) async {
    await _pump(tester, _order('IN_TRANSIT'));
    await tester.pumpAndSettle();
    expect(_done(tester), [true, true, true, false]);
    expect(_view(tester).truckAt, 0.545);
    expect(find.text('Track Order'), findsOneWidget);
    expect(find.text('Order Status'), findsOneWidget);
    expect(find.text('Packing'), findsOneWidget);
    expect(find.text('Picked'), findsOneWidget);
    expect(find.text('In Transit'), findsOneWidget);
    expect(find.text('Delivered'), findsOneWidget);
    expect(find.text('Order placed on 3 Nov 2026'), findsOneWidget);
    expect(find.text('Home - 925 S Chugach St'), findsOneWidget);
  });

  testWidgets('a placed order is only packing', (tester) async {
    await _pump(tester, _order('PLACED'));
    await tester.pumpAndSettle();
    expect(_done(tester), [true, false, false, false]);
    expect(_view(tester).truckAt, isNull);
  });

  testWidgets('a delivered order has every step done and no truck on the road', (tester) async {
    await _pump(tester, _order('DELIVERED'));
    await tester.pumpAndSettle();
    expect(_done(tester), [true, true, true, true]);
    expect(_view(tester).truckAt, isNull);
  });

  testWidgets('without an address the last step says where it goes', (tester) async {
    await _pump(tester, _order('PICKED', address: ''));
    await tester.pumpAndSettle();
    expect(_done(tester), [true, true, false, false]);
    expect(_view(tester).truckAt, 0.25);
    expect(find.text('To your delivery address'), findsOneWidget);
  });

  testWidgets('without a courier the call button says none is assigned yet', (tester) async {
    await _pump(tester, _order('IN_TRANSIT'));
    expect(find.text('Your courier'), findsOneWidget);
    expect(find.text('Will be assigned soon'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('track-call')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('No courier has been assigned yet'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('shows the courier the admin assigned and copies the number where it cannot dial', (tester) async {
    await _pump(
      tester,
      _order('IN_TRANSIT', courierName: 'Omar Hassan', courierPhone: '+970 599 123 456'),
      dial: (uri) async => false,
    );
    expect(find.text('Omar Hassan'), findsOneWidget);
    expect(find.text('Delivery Guy'), findsOneWidget);
    expect(find.text('Your courier'), findsNothing);
    await tester.tap(find.byKey(const ValueKey('track-call')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Number copied: +970 599 123 456'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('the call button dials the courier', (tester) async {
    final dialed = <Uri>[];
    await _pump(
      tester,
      _order('IN_TRANSIT', courierName: 'Omar Hassan', courierPhone: '+970 599 123 456'),
      dial: (uri) async {
        dialed.add(uri);
        return true;
      },
    );
    await tester.tap(find.byKey(const ValueKey('track-call')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(dialed.single.toString(), 'tel:+970599123456');
    expect(find.textContaining('Number copied'), findsNothing);
  });

  testWidgets('reads the order again by itself so a new status and courier show up', (tester) async {
    final api = _FakeApi([_order('PLACED')]);
    await _pump(tester, _order('PLACED'), api: api, pollInterval: const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(_done(tester), [true, false, false, false]);
    api.orders = [_order('IN_TRANSIT', courierName: 'Omar Hassan', courierPhone: '+970599123456')];
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();
    expect(_done(tester), [true, true, true, false]);
    expect(_view(tester).truckAt, 0.545);
    expect(find.text('Omar Hassan'), findsOneWidget);
    expect(api.listCalls, greaterThan(0));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Your Order Is On Its Way!'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('keeps the order on screen when reading it again fails', (tester) async {
    final api = _FakeApi(const <StoreOrder>[]);
    await _pump(tester, _order('PICKED'), api: api, pollInterval: const Duration(seconds: 2));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();
    expect(_done(tester), [true, true, false, false]);
  });

  testWidgets('the back arrow leads home when there is nothing to go back to', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _order('IN_TRANSIT'), onRoute: (s) => routes.add(s.name));
    await tester.tap(find.byKey(const ValueKey('track-back')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.homepage);
  });

  testWidgets('the X of the sheet leads home when there is nothing to go back to', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _order('IN_TRANSIT'), onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('track-close')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.homepage);
  });

  testWidgets('the bell opens the notifications', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _order('IN_TRANSIT'), onRoute: (s) => routes.add(s.name));
    await tester.tap(find.byKey(const ValueKey('track-bell')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.notifications);
  });

  testWidgets('an address without a pin draws the sketch map', (tester) async {
    await _pump(tester, _order('IN_TRANSIT'), mapBuilder: _fakeMap);
    await tester.pumpAndSettle();
    expect(_view(tester).liveMap, isNull);
    expect(find.byKey(const ValueKey('track-map')), findsOneWidget);
  });

  testWidgets('an address with a pin draws the real map and no courier before pick-up', (tester) async {
    await _pump(tester, _order('PLACED', destLat: 31.53, destLng: 35.09), mapBuilder: _fakeMap);
    await tester.pumpAndSettle();
    expect(find.text('map 31.53,35.09 courier null,null'), findsOneWidget);
    expect(find.byKey(const ValueKey('track-map')), findsNothing);
  });

  testWidgets('the courier moves on the map when the server reports a new position', (tester) async {
    final api = _FakeApi([_order('IN_TRANSIT', destLat: 31.53, destLng: 35.09, courierLat: 31.50, courierLng: 35.00)]);
    await _pump(
      tester,
      api.orders.first,
      api: api,
      pollInterval: const Duration(seconds: 1),
      mapBuilder: _fakeMap,
    );
    await tester.pumpAndSettle();
    expect(find.text('map 31.53,35.09 courier 31.5,35.0'), findsOneWidget);
    api.orders = [_order('IN_TRANSIT', destLat: 31.53, destLng: 35.09, courierLat: 31.52, courierLng: 35.08)];
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
    expect(find.text('map 31.53,35.09 courier 31.52,35.08'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
