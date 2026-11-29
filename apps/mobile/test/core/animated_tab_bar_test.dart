import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/animated_tab_bar.dart';

/// Where the pill sits for a tab of a 390 px wide bar: 24 px sides, five equal slots of 68.4 px.
double _centreOf(AppTab tab) => 24.0 + 68.4 * (tab.index + 0.5);

Future<void> _pump(
  WidgetTester tester, {
  AppTab selected = AppTab.home,
  required ValueChanged<AppTab> onTap,
  Duration settle = const Duration(milliseconds: 50),
  Duration returnAfter = const Duration(seconds: 2),
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: Align(
          alignment: Alignment.bottomCenter,
          child: SizedBox(
            width: 390,
            height: 86,
            child: AnimatedTabBar(
              selected: selected,
              onTap: onTap,
              settle: settle,
              returnAfter: returnAfter,
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

double _pillCentre(WidgetTester tester) =>
    tester.getCenter(find.byKey(const ValueKey('tab-indicator'))).dx;

double _pillWidth(WidgetTester tester) =>
    tester.getSize(find.byKey(const ValueKey('tab-indicator'))).width;

void main() {
  testWidgets('draws the five tabs of the design', (tester) async {
    await _pump(tester, onTap: (_) {});
    for (final label in ['Home', 'Search', 'Saved', 'Cart', 'Account']) {
      expect(find.text(label), findsOneWidget);
    }
  });

  testWidgets('the pill starts under the selected tab', (tester) async {
    await _pump(tester, selected: AppTab.saved, onTap: (_) {});
    expect(_pillCentre(tester), closeTo(_centreOf(AppTab.saved), 0.5));
    expect(_pillWidth(tester), closeTo(22.0, 0.5));
  });

  testWidgets('a tap plays the motion first and calls back after it', (tester) async {
    final calls = <AppTab>[];
    await _pump(tester, onTap: calls.add);
    await tester.tap(find.byKey(const ValueKey('tab-saved')));
    await tester.pump(const Duration(milliseconds: 10));
    expect(calls, isEmpty);
    // the ring pulses out of the tapped icon
    expect(find.byKey(const ValueKey('tab-ring')), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 60));
    expect(calls, [AppTab.saved]);
    await tester.pump(const Duration(seconds: 3));
  });

  testWidgets('the pill travels to the tapped tab, stretching on the way', (tester) async {
    await _pump(tester, onTap: (_) {});
    await tester.tap(find.byKey(const ValueKey('tab-cart')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    // on its way the pill is longer than at rest
    expect(_pillWidth(tester), greaterThan(30.0));
    await tester.pump(const Duration(milliseconds: 500));
    expect(_pillCentre(tester), closeTo(_centreOf(AppTab.cart), 0.5));
    expect(_pillWidth(tester), closeTo(22.0, 0.5));
    await tester.pump(const Duration(seconds: 3));
  });

  testWidgets('it slides back to the screen\'s own tab when nothing changed', (tester) async {
    await _pump(tester, onTap: (_) {}, returnAfter: const Duration(milliseconds: 100));
    await tester.tap(find.byKey(const ValueKey('tab-account')));
    await tester.pump(const Duration(milliseconds: 60));
    // the pill rests on the tapped tab, then the return timer starts its slide back
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pump(const Duration(seconds: 1));
    expect(_pillCentre(tester), closeTo(_centreOf(AppTab.home), 0.5));
  });

  testWidgets('tapping the tab we are on still calls back', (tester) async {
    final calls = <AppTab>[];
    await _pump(tester, onTap: calls.add);
    await tester.tap(find.byKey(const ValueKey('tab-home')));
    await tester.pump(const Duration(milliseconds: 60));
    expect(calls, [AppTab.home]);
    expect(_pillCentre(tester), closeTo(_centreOf(AppTab.home), 0.5));
    await tester.pump(const Duration(seconds: 3));
  });

  testWidgets('a new selected tab moves the pill', (tester) async {
    await _pump(tester, onTap: (_) {});
    await _pump(tester, selected: AppTab.search, onTap: (_) {});
    await tester.pump(const Duration(milliseconds: 600));
    expect(_pillCentre(tester), closeTo(_centreOf(AppTab.search), 0.5));
  });

  testWidgets('every tab has a spoken label', (tester) async {
    final handle = tester.ensureSemantics();
    await _pump(tester, selected: AppTab.saved, onTap: (_) {});
    for (final label in ['Home', 'Search', 'Saved', 'Cart', 'Account']) {
      expect(find.bySemanticsLabel(label), findsOneWidget);
    }
    handle.dispose();
  });
}
