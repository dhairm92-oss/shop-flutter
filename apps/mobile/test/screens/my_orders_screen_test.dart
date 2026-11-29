import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/my_orders_view.dart';
import 'package:mobile/screens/my_orders_screen.dart';
import 'package:mobile/services/api_client.dart';

StoreOrderLine _line(String id, String title, String size, {int quantity = 1, double unit = 1190, int? rating}) =>
    StoreOrderLine(
      itemId: 'item-$id',
      title: title,
      image: '/images/$id.png',
      size: size,
      quantity: quantity,
      unitPrice: unit,
      lineTotal: unit * quantity,
      rating: rating,
    );

StoreOrder _order(String id, String status, List<StoreOrderLine> items) => StoreOrder(
  id: id,
  paymentMethod: 'cash',
  status: status,
  count: items.fold<int>(0, (sum, l) => sum + l.quantity),
  subtotal: 0,
  vat: 0,
  shippingFee: 80,
  total: 0,
  createdAt: '2026-11-03T10:00:00.000Z',
  address: 'Home - 1 Main St',
  items: items,
);

List<StoreOrder> _sample() => [
  _order('o1', 'IN_TRANSIT', [_line('a', 'Regular Fit Slogan', 'M'), _line('b', 'Regular Fit Polo', 'L', quantity: 2, unit: 1100)]),
  _order('o2', 'PICKED', [_line('c', 'Regular Fit Black', 'S')]),
  _order('o3', 'DELIVERED', [_line('d', 'Regular Fit V-Neck', 'S'), _line('e', 'Regular Fit Pink', 'M', rating: 4)]),
  _order('o4', 'PLACED', [_line('f', 'Regular Fit Hoodie', 'XL')]),
];

class _FakeApi extends ApiClient {
  _FakeApi({List<StoreOrder>? orders, this.failList = false, this.failReview = false, this.gate})
    : orders = orders ?? <StoreOrder>[],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<StoreOrder> orders;
  bool failList;
  final bool failReview;
  final Completer<void>? gate;
  int listCalls = 0;
  final List<String> reviews = <String>[];

  @override
  Future<List<StoreOrder>> listStoreOrders() async {
    listCalls++;
    final wait = gate;
    if (wait != null) await wait.future;
    if (failList) throw const ApiException('orders down', statusCode: 500);
    return List<StoreOrder>.of(orders);
  }

  @override
  Future<ReviewSummary> addStoreReview(
    String itemId, {
    required int rating,
    required String comment,
  }) async {
    if (failReview) throw const ApiException('review down', statusCode: 500);
    reviews.add('$itemId|$rating|$comment');
    return const ReviewSummary(
      reviews: <StoreReview>[],
      count: 1,
      average: 4,
      breakdown: <int, int>{1: 0, 2: 0, 3: 0, 4: 1, 5: 0},
    );
  }
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  void Function(RouteSettings)? onRoute,
  MyOrdersTab tab = MyOrdersTab.ongoing,
  Duration? pollInterval,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: MyOrdersScreen(apiClient: api, initialTab: tab, pollInterval: pollInterval),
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

MyOrdersView _view(WidgetTester tester) => tester.widget<MyOrdersView>(find.byType(MyOrdersView));

String _chip(WidgetTester tester, int i) =>
    tester.widget<Text>(find.descendant(of: find.byKey(ValueKey('order-status-$i')), matching: find.byType(Text))).data!;

void main() {
  testWidgets('shows no cards and no empty message while the orders load', (tester) async {
    final gate = Completer<void>();
    await _pump(tester, _FakeApi(orders: _sample(), gate: gate));
    await tester.pump();
    expect(_view(tester).cards, isEmpty);
    expect(find.text('No Ongoing Orders!'), findsNothing);
    expect(find.text('Regular Fit Slogan'), findsNothing);
    gate.complete();
    await tester.pumpAndSettle();
    expect(_view(tester).cards, isNotEmpty);
  });

  testWidgets('reads the orders again by itself so a status the admin changes shows up', (tester) async {
    final api = _FakeApi(orders: [_order('o1', 'PLACED', [_line('a', 'Regular Fit Slogan', 'M')])]);
    await _pump(tester, api, pollInterval: const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(_chip(tester, 0), 'Packing');
    api.orders
      ..clear()
      ..add(_order('o1', 'PICKED', [_line('a', 'Regular Fit Slogan', 'M')]));
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();
    expect(_chip(tester, 0), 'Picked');
    expect(api.listCalls, greaterThan(1));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Order Picked Up!'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('keeps the list when reading the orders again fails', (tester) async {
    final api = _FakeApi(orders: [_order('o1', 'PLACED', [_line('a', 'Regular Fit Slogan', 'M')])]);
    await _pump(tester, api, pollInterval: const Duration(seconds: 2));
    await tester.pumpAndSettle();
    api.failList = true;
    await tester.pump(const Duration(seconds: 3));
    await tester.pump();
    expect(_chip(tester, 0), 'Packing');
    expect(find.text('No Ongoing Orders!'), findsNothing);
  });

  testWidgets('Ongoing shows every product of the orders on their way with the right chips', (tester) async {
    await _pump(tester, _FakeApi(orders: _sample()));
    await tester.pumpAndSettle();
    final cards = _view(tester).cards;
    expect(cards.map((c) => c.title), [
      'Regular Fit Slogan',
      'Regular Fit Polo',
      'Regular Fit Black',
      'Regular Fit Hoodie',
    ]);
    expect(cards.map((c) => c.status), ['In Transit', 'In Transit', 'Picked', 'Packing']);
    expect(cards.every((c) => c.action == MyOrderAction.track), isTrue);
    expect(cards[0].size, 'Size M');
    expect(cards[1].size, 'Size L · Qty 2');
    expect(cards[1].price, '\$ 2,200');
    expect(cards[0].image, 'http://api.test/images/a.png');
    expect(find.text('Regular Fit V-Neck'), findsNothing);
    expect(find.text('Track Order'), findsNWidgets(4));
    expect(_chip(tester, 2), 'Picked');
  });

  testWidgets('Completed shows the delivered products: Leave Review, or the rating already given', (tester) async {
    await _pump(tester, _FakeApi(orders: _sample()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('tab-completed')));
    await tester.pumpAndSettle();
    final cards = _view(tester).cards;
    expect(cards.map((c) => c.title), ['Regular Fit V-Neck', 'Regular Fit Pink']);
    expect(cards.map((c) => c.status), ['Completed', 'Completed']);
    expect(cards[0].action, MyOrderAction.leaveReview);
    expect(cards[1].action, MyOrderAction.rated);
    expect(find.text('Leave Review'), findsOneWidget);
    expect(find.text('4/5'), findsOneWidget);
    expect(find.text('Regular Fit Slogan'), findsNothing);
    // and back to Ongoing
    await tester.tap(find.byKey(const ValueKey('tab-ongoing')));
    await tester.pumpAndSettle();
    expect(find.text('Regular Fit Slogan'), findsOneWidget);
  });

  testWidgets('shows the empty message of each tab', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    expect(find.text('No Ongoing Orders!'), findsOneWidget);
    expect(find.text('You don’t have any ongoing orders at this time.'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('tab-completed')));
    await tester.pumpAndSettle();
    expect(find.text('No Completed Orders!'), findsOneWidget);
    expect(find.text('No Ongoing Orders!'), findsNothing);
  });

  testWidgets('a failed load shows the error and the empty message', (tester) async {
    await _pump(tester, _FakeApi(failList: true));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('orders down'), findsOneWidget);
    expect(find.text('No Ongoing Orders!'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('Track Order opens the tracking of that order', (tester) async {
    await _pump(tester, _FakeApi(orders: _sample()));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('track-2')));
    await tester.pumpAndSettle();
    expect(find.text('Order Status'), findsOneWidget);
    expect(find.text('Delivered'), findsOneWidget);
  });

  testWidgets('Leave Review needs a text, then sends the rating and reloads', (tester) async {
    final api = _FakeApi(orders: _sample());
    await _pump(tester, api, tab: MyOrdersTab.completed);
    await tester.pumpAndSettle();
    expect(find.text('Leave a Review'), findsNothing);
    await tester.tap(find.byKey(const ValueKey('review-0')));
    await tester.pumpAndSettle();
    expect(find.text('Leave a Review'), findsOneWidget);
    expect(find.text('How was your order?'), findsOneWidget);

    // an empty review is not sent
    await tester.tap(find.byKey(const ValueKey('review-submit')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Please write your review.'), findsOneWidget);
    expect(api.reviews, isEmpty);
    await _drain(tester);

    await tester.tap(find.byKey(const ValueKey('review-star-4')));
    await tester.pump();
    await tester.enterText(find.byKey(const ValueKey('review-text')), 'Great fit');
    await tester.tap(find.byKey(const ValueKey('review-submit')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(api.reviews, ['item-d|4|Great fit']);
    expect(find.text('Leave a Review'), findsNothing);
    expect(find.text('Thanks for your review!'), findsOneWidget);
    expect(api.listCalls, 2);
    await _drain(tester);
  });

  testWidgets('the sheet opens with five stars and closes with X or the dim background', (tester) async {
    await _pump(tester, _FakeApi(orders: _sample()), tab: MyOrdersTab.completed);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('review-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('review-sheet')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('review-close')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('review-sheet')), findsNothing);

    await tester.tap(find.byKey(const ValueKey('review-0')));
    await tester.pumpAndSettle();
    await tester.tapAt(const Offset(195, 200));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('review-sheet')), findsNothing);
  });

  testWidgets('a failed review keeps the sheet open and says why', (tester) async {
    final api = _FakeApi(orders: _sample(), failReview: true);
    await _pump(tester, api, tab: MyOrdersTab.completed);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('review-0')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('review-text')), 'Nice');
    await tester.tap(find.byKey(const ValueKey('review-submit')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('review down'), findsOneWidget);
    expect(find.text('Leave a Review'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('the back arrow leads home when there is nothing to go back to', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('my-orders-back')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.homepage);
  });

  testWidgets('the bell opens the notifications', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('my-orders-bell')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.notifications);
  });
}
