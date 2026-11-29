import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/unread_bell_watcher.dart';
import 'package:mobile/design/bell_badge.dart';
import 'package:mobile/services/api_client.dart';

class _FakeApi extends ApiClient {
  _FakeApi(this.items) : super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  List<StoreNotification> items;
  int calls = 0;
  bool fail = false;

  @override
  Future<List<StoreNotification>> listStoreNotifications() async {
    calls++;
    if (fail) throw Exception('offline');
    return items;
  }
}

StoreNotification _note(String id, {bool read = false}) =>
    StoreNotification(id: id, kind: 'ORDER_PLACED', createdAt: '2026-11-07T10:00:00Z', read: read);

Widget _bell() => const MaterialApp(
  home: Scaffold(
    body: Center(
      child: SizedBox(width: 24, height: 24, child: BellBadge(child: Icon(Icons.notifications_none))),
    ),
  ),
);

void main() {
  tearDown(() => UnreadBell.count.value = 0);

  testWidgets('the bell shows no badge when nothing is unread', (tester) async {
    await tester.pumpWidget(_bell());
    expect(find.byKey(const ValueKey('bell-badge')), findsNothing);
  });

  testWidgets('the badge shows the number, and 9+ for ten or more, and follows changes', (tester) async {
    await tester.pumpWidget(_bell());
    UnreadBell.count.value = 3;
    await tester.pump();
    expect(find.text('3'), findsOneWidget);
    UnreadBell.count.value = 12;
    await tester.pump();
    expect(find.text('9+'), findsOneWidget);
    UnreadBell.count.value = 0;
    await tester.pump();
    expect(find.byKey(const ValueKey('bell-badge')), findsNothing);
  });

  testWidgets('the watcher counts the unread notifications and reads again every round', (tester) async {
    final api = _FakeApi([_note('1'), _note('2'), _note('3', read: true)]);
    await tester.pumpWidget(
      MaterialApp(home: UnreadBellWatcher(apiClient: api, every: const Duration(seconds: 5), child: const SizedBox())),
    );
    await tester.pump();
    expect(UnreadBell.count.value, 2);
    api.items = [_note('1'), _note('2'), _note('3'), _note('4')];
    await tester.pump(const Duration(seconds: 6));
    expect(UnreadBell.count.value, 4);
    expect(api.calls, 2);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('a failed read keeps the last number', (tester) async {
    final api = _FakeApi([_note('1')]);
    await tester.pumpWidget(
      MaterialApp(home: UnreadBellWatcher(apiClient: api, every: const Duration(seconds: 5), child: const SizedBox())),
    );
    await tester.pump();
    expect(UnreadBell.count.value, 1);
    api.fail = true;
    await tester.pump(const Duration(seconds: 6));
    expect(UnreadBell.count.value, 1);
    await tester.pumpWidget(const SizedBox());
  });
}
