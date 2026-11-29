import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/saved_items_empty_view.dart';
import 'package:mobile/screens/saved_items_empty_screen.dart';

Future<void> _pump(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: const SavedItemsEmptyScreen(),
      onGenerateRoute: (settings) => MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => Scaffold(body: Text('route ${settings.name}')),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

SavedItemsEmptyView _view(WidgetTester tester) =>
    tester.widget<SavedItemsEmptyView>(find.byType(SavedItemsEmptyView));

void main() {
  testWidgets('shows the empty design in English', (tester) async {
    await _pump(tester);
    expect(find.text('Saved Items'), findsOneWidget);
    expect(find.text('No Saved Items!'), findsOneWidget);
  });

  testWidgets('back opens Home when there is nothing to go back to', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the Home tab opens the Homepage', (tester) async {
    await _pump(tester);
    _view(tester).onHome!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
  });

  testWidgets('the animated bar: Home opens the Homepage after the motion', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('tab-home')));
    await tester.pump(const Duration(milliseconds: 300));
    // the screen change has started; let its transition finish
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.homepage}'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the Search tab opens the Search screen', (tester) async {
    await _pump(tester);
    _view(tester).onSearch!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.search}'), findsOneWidget);
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    await _pump(tester);
    await tester.pumpAndSettle();
    _view(tester).onBell!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.notifications}'), findsOneWidget);
  });

  testWidgets('Cart opens My Cart', (tester) async {
    await _pump(tester);
    _view(tester).onCart!();
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.myCart}'), findsOneWidget);
  });

  testWidgets('Account opens the Account screen', (tester) async {
    await _pump(tester);
    _view(tester).onAccount!();
    await tester.pumpAndSettle();
    expect(find.text('route ${AppRoutes.account}'), findsOneWidget);
  });
}
