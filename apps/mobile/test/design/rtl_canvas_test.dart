import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/animated_tab_bar.dart';
import 'package:mobile/design/screens/my_orders_view.dart';
import 'package:mobile/design/screens/notifications_list_view.dart';

Widget _app(Locale locale, Widget home) => MaterialApp(
  locale: locale,
  supportedLocales: const [Locale('en'), Locale('ar')],
  localizationsDelegates: const [
    GlobalMaterialLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
  ],
  home: home,
);

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('English: the back arrow is at the left and the bell at the right', (tester) async {
    _phone(tester);
    await tester.pumpWidget(_app(const Locale('en'), const NotificationsListView()));
    expect(tester.getCenter(find.byKey(const ValueKey('onBack'))).dx, lessThan(100));
    expect(tester.getCenter(find.byKey(const ValueKey('onBell'))).dx, greaterThan(290));
  });

  testWidgets('Arabic: the whole canvas is mirrored, the back arrow at the right and the bell at the left', (tester) async {
    _phone(tester);
    await tester.pumpWidget(_app(const Locale('ar'), const NotificationsListView()));
    expect(tester.getCenter(find.byKey(const ValueKey('onBack'))).dx, greaterThan(290));
    expect(tester.getCenter(find.byKey(const ValueKey('onBell'))).dx, lessThan(100));
  });

  testWidgets('Arabic: the My Orders tabs swap sides, Ongoing is on the right', (tester) async {
    _phone(tester);
    await tester.pumpWidget(_app(const Locale('ar'), const MyOrdersView(cards: <MyOrdersCard>[])));
    await tester.pumpAndSettle();
    final ongoing = tester.getCenter(find.byKey(const ValueKey('tab-ongoing'))).dx;
    final completed = tester.getCenter(find.byKey(const ValueKey('tab-completed'))).dx;
    expect(ongoing, greaterThan(completed));
  });

  testWidgets('the bottom bar keeps its order (Home left, Account right) in Arabic', (tester) async {
    _phone(tester);
    await tester.pumpWidget(
      _app(const Locale('ar'), Scaffold(body: Align(alignment: Alignment.bottomCenter, child: AnimatedTabBar(selected: AppTab.home, onTap: (_) {})))),
    );
    final home = tester.getCenter(find.byKey(const ValueKey('tab-home'))).dx;
    final account = tester.getCenter(find.byKey(const ValueKey('tab-account'))).dx;
    expect(home, lessThan(account));
  });
}
