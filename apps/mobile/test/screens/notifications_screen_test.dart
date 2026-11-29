import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/notifications_screen.dart';
import 'package:mobile/services/api_client.dart';

class _FakeApi extends ApiClient {
  _FakeApi([List<StoreNotification>? items])
    : items = items ?? <StoreNotification>[],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  List<StoreNotification> items;
  bool fail = false;
  int markCalls = 0;

  @override
  Future<List<StoreNotification>> listStoreNotifications() async {
    if (fail) throw const ApiException('down', statusCode: 500);
    return List<StoreNotification>.of(items);
  }

  @override
  Future<List<StoreNotification>> markStoreNotificationsRead() async {
    markCalls++;
    return List<StoreNotification>.of(items);
  }

  @override
  Future<List<StoreOrder>> listStoreOrders() async => <StoreOrder>[];
}

StoreNotification _note(String id, String kind, DateTime at, {bool read = true, String detail = ''}) =>
    StoreNotification(
      id: id,
      kind: kind,
      orderId: 'o1',
      detail: detail,
      read: read,
      createdAt: at.toUtc().toIso8601String(),
    );

Future<void> _pump(WidgetTester tester, [ApiClient? api]) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: NotificationsScreen(apiClient: api ?? _FakeApi(), pollInterval: null),
      onGenerateRoute: (settings) => MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => Scaffold(body: Text('route ${settings.name}')),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// Taps a tab, lets its motion play and the screen change finish, then lets the bar's timers end.
Future<void> _tapTab(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(ValueKey(key)));
  await tester.pump(const Duration(milliseconds: 300));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('shows the empty design in English and no sample notifications', (tester) async {
    await _pump(tester);
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('You haven’t gotten any notifications yet!'), findsOneWidget);
    expect(find.text('We’ll alert you when something cool happens.'), findsOneWidget);
    // the sample notifications drawn in Figma never show
    expect(find.text('30% Special Discount!'), findsNothing);
    expect(find.text('Top Up E-wallet Successfully!'), findsNothing);
    expect(find.text('Today'), findsNothing);
  });

  testWidgets('lists what happened to the orders under Today, Yesterday and the date', (tester) async {
    final now = DateTime.now();
    final yesterday = DateTime(now.year, now.month, now.day - 1, 12);
    final api = _FakeApi([
      _note('n1', 'ORDER_DELIVERED', now),
      _note('n2', 'COURIER_ASSIGNED', now, detail: 'Omar'),
      _note('n3', 'ORDER_PLACED', yesterday),
      _note('n4', 'ORDER_PICKED', DateTime(2026, 6, 7, 12)),
    ]);
    await _pump(tester, api);
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Today'), findsOneWidget);
    expect(find.text('Yesterday'), findsOneWidget);
    expect(find.text('June 7, 2026'), findsOneWidget);
    expect(find.text('Order Delivered!'), findsOneWidget);
    expect(find.text('Courier Assigned'), findsOneWidget);
    expect(find.text('Omar will deliver your order.'), findsOneWidget);
    expect(find.text('Order Placed!'), findsOneWidget);
    expect(find.text('Order Picked Up!'), findsOneWidget);
    expect(find.text('You haven’t gotten any notifications yet!'), findsNothing);
  });

  testWidgets('a new notification has a dot and opening the screen marks everything as seen', (tester) async {
    final now = DateTime.now();
    final api = _FakeApi([
      _note('n1', 'ORDER_IN_TRANSIT', now, read: false),
      _note('n2', 'ORDER_PLACED', now),
    ]);
    await _pump(tester, api);
    expect(find.byKey(const ValueKey('notification-dot-0')), findsOneWidget);
    expect(find.byKey(const ValueKey('notification-dot-1')), findsNothing);
    expect(api.markCalls, 1);
  });

  testWidgets('with nothing unread the server is not asked to mark anything', (tester) async {
    final api = _FakeApi([_note('n1', 'ORDER_PLACED', DateTime.now())]);
    await _pump(tester, api);
    expect(api.markCalls, 0);
  });

  testWidgets('tapping a delivered order opens My Orders', (tester) async {
    final api = _FakeApi([_note('n1', 'ORDER_DELIVERED', DateTime.now())]);
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('notification-0')));
    await tester.pumpAndSettle();
    expect(find.text('My Orders'), findsOneWidget);
  });

  testWidgets('a cancelled order has nowhere to open', (tester) async {
    final api = _FakeApi([_note('n1', 'ORDER_CANCELLED', DateTime.now())]);
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('notification-0')));
    await tester.pumpAndSettle();
    expect(find.text('My Orders'), findsNothing);
    expect(find.text('Order Cancelled'), findsOneWidget);
  });

  testWidgets('an unreachable server shows the empty design', (tester) async {
    final api = _FakeApi()..fail = true;
    await _pump(tester, api);
    expect(find.text('You haven’t gotten any notifications yet!'), findsOneWidget);
  });

  testWidgets('reads the list again by itself so a new notification shows up', (tester) async {
    final api = _FakeApi();
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(home: NotificationsScreen(apiClient: api, pollInterval: const Duration(seconds: 2))),
    );
    await tester.pumpAndSettle();
    expect(find.text('You haven’t gotten any notifications yet!'), findsOneWidget);
    api.items = [_note('n1', 'ORDER_IN_TRANSIT', DateTime.now(), read: false)];
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();
    await tester.pump();
    expect(find.text('Your Order Is On Its Way!'), findsOneWidget);
    expect(find.text('You haven’t gotten any notifications yet!'), findsNothing);
  });

  testWidgets('back opens Home when there is nothing to go back to', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the bell does nothing on the notifications themselves', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Coming soon'), findsNothing);
  });

  testWidgets('the bar draws Home as the selected tab', (tester) async {
    await _pump(tester);
    for (final label in ['Home', 'Search', 'Saved', 'Cart', 'Account']) {
      expect(find.text(label), findsOneWidget);
    }
    expect(find.byKey(const ValueKey('tab-indicator')), findsOneWidget);
  });

  testWidgets('the Home tab opens the Homepage', (tester) async {
    await _pump(tester);
    await _tapTab(tester, 'tab-home');
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Search tab opens Search', (tester) async {
    await _pump(tester);
    await _tapTab(tester, 'tab-search');
    expect(find.text('route ${DesignRoutes.search}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Saved tab opens Saved Items', (tester) async {
    await _pump(tester);
    await _tapTab(tester, 'tab-saved');
    expect(find.text('route ${DesignRoutes.savedItems}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Cart tab opens My Cart', (tester) async {
    await _pump(tester);
    await _tapTab(tester, 'tab-cart');
    expect(find.text('route ${DesignRoutes.myCart}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Account tab opens the Account screen', (tester) async {
    await _pump(tester);
    await _tapTab(tester, 'tab-account');
    expect(find.text('route ${AppRoutes.account}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });
}
