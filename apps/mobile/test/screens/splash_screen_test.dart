import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/splash_screen.dart';

void main() {
  testWidgets(
      'Navigates to onboarding route after 5 seconds via pushReplacementNamed',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390.0, 844.0);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        routes: {
          DesignRoutes.onboarding: (context) => const Scaffold(
                body: Text('Onboarding View Destination'),
              ),
        },
        home: const SplashScreen(),
      ),
    );

    expect(find.byType(SplashScreen), findsOneWidget);
    expect(find.text('Onboarding View Destination'), findsNothing);

    // Advance 4.9 seconds: the timer has not elapsed yet
    await tester.pump(const Duration(milliseconds: 4900));
    expect(find.byType(SplashScreen), findsOneWidget);
    expect(find.text('Onboarding View Destination'), findsNothing);

    // Advance 100ms to hit exactly 5 seconds: timer fires and navigation begins
    await tester.pump(const Duration(milliseconds: 100));
    // Advance to complete the route replacement animation
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(SplashScreen), findsNothing);
    expect(find.text('Onboarding View Destination'), findsOneWidget);
  });

  testWidgets('Disposal cancels the timer and prevents late navigation',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390.0, 844.0);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    bool navigated = false;

    await tester.pumpWidget(
      MaterialApp(
        routes: {
          DesignRoutes.onboarding: (context) {
            navigated = true;
            return const Scaffold(
              body: Text('Onboarding View Destination'),
            );
          },
        },
        home: const SplashScreen(),
      ),
    );

    expect(find.byType(SplashScreen), findsOneWidget);

    // Advance 2 seconds (less than 5s)
    await tester.pump(const Duration(seconds: 2));
    expect(navigated, isFalse);

    // Dispose SplashScreen by replacing the root widget tree
    await tester.pumpWidget(
      MaterialApp(
        routes: {
          DesignRoutes.onboarding: (context) {
            navigated = true;
            return const Scaffold(
              body: Text('Onboarding View Destination'),
            );
          },
        },
        home: const Scaffold(
          body: Text('Different Screen'),
        ),
      ),
    );

    expect(find.byType(SplashScreen), findsNothing);
    expect(find.text('Different Screen'), findsOneWidget);

    // Advance past 5 seconds (5 more seconds, total 7 seconds)
    await tester.pump(const Duration(seconds: 5));

    // Verify timer was canceled and navigation callback was not called
    expect(navigated, isFalse);
    expect(find.text('Onboarding View Destination'), findsNothing);
  });
}
