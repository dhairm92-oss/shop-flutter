import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/notifications3_screen.dart';

Future<void> _pump(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: const Notifications3Screen(),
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
