import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/onboarding_screen.dart';

Future<List<String?>> _show(WidgetTester tester, {Size size = const Size(390, 844)}) async {
  final routes = <String?>[];
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: const OnboardingScreen(),
      onGenerateRoute: (settings) {
        routes.add(settings.name);
        return MaterialPageRoute<void>(settings: settings, builder: (_) => const Scaffold(body: Text('next')));
      },
    ),
  );
  await tester.pumpAndSettle();
  return routes;
}

void main() {
  testWidgets('shows the photo, the headline and both buttons without overflow', (tester) async {
    await _show(tester);
    expect(find.byKey(const ValueKey('onboarding-photo')), findsOneWidget);
    expect(find.byKey(const ValueKey('onboarding-title')), findsOneWidget);
    expect(find.text('Define yourself in your unique way.'), findsWidgets);
    expect(find.text('Get Started'), findsOneWidget);
    expect(find.byKey(const ValueKey('onLogin')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('fits a small phone and a wide desktop window', (tester) async {
    await _show(tester, size: const Size(320, 640));
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    await _show(tester, size: const Size(1400, 900));
    expect(find.text('Get Started'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Get Started opens Sign Up and Log in opens Login', (tester) async {
    final routes = await _show(tester);
    await tester.tap(find.byKey(const ValueKey('onGetStarted')));
    await tester.pumpAndSettle();
    expect(routes, contains(DesignRoutes.signUp));
    await tester.pumpWidget(const SizedBox());
    final routes2 = await _show(tester);
    await tester.tap(find.byKey(const ValueKey('onLogin')));
    await tester.pumpAndSettle();
    expect(routes2, contains(DesignRoutes.login));
  });
}
