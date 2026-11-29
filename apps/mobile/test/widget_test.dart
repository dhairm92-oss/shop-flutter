import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/screens/onboarding_screen.dart';
import 'package:mobile/screens/splash_screen.dart';
import 'package:mobile/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

ProviderContainer _containerWith(SharedPreferences prefs) {
  final container = ProviderContainer(
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Opens on the Splash screen generated from Figma', (
    WidgetTester tester,
  ) async {
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: const FashionStoreApp(),
      ),
    );
    await tester.pump();

    expect(find.byType(SplashScreen), findsOneWidget);
  });

  testWidgets('Navigates from Splash to Onboarding after 5 seconds', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390.0, 844.0);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final previous = FlutterError.onError;
    FlutterError.onError = (details) {
      if (details.toString().contains('overflowed')) return;
      previous?.call(details);
    };

    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: const FashionStoreApp(),
      ),
    );
    await tester.pump();
    expect(find.byType(SplashScreen), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pump(const Duration(milliseconds: 500));

    FlutterError.onError = previous;

    expect(find.byType(SplashScreen), findsNothing);
    expect(find.byType(OnboardingScreen), findsOneWidget);
  });

  testWidgets('Uses English LTR as the default direction', (
    WidgetTester tester,
  ) async {
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: const FashionStoreApp(),
      ),
    );
    await tester.pump();

    final textDirection = Directionality.of(
      tester.element(find.byType(SplashScreen)),
    );
    expect(textDirection, TextDirection.ltr);
  });

  testWidgets('Switching language changes the direction to RTL', (
    WidgetTester tester,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    final container = _containerWith(prefs);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const FashionStoreApp(),
      ),
    );
    await tester.pump();

    await container.read(localeProvider.notifier).setLocale(const Locale('ar'));
    await tester.pump();

    final textDirection = Directionality.of(
      tester.element(find.byType(SplashScreen)),
    );
    expect(textDirection, TextDirection.rtl);
    expect(prefs.getString('selected_locale'), 'ar');
  });

  testWidgets('A mouse drag scrolls a horizontal list', (
    WidgetTester tester,
  ) async {
    final scrollController = ScrollController();
    addTearDown(scrollController.dispose);

    await tester.pumpWidget(
      MaterialApp(
        scrollBehavior: const AppScrollBehavior(),
        home: Scaffold(
          body: ListView.builder(
            controller: scrollController,
            scrollDirection: Axis.horizontal,
            itemCount: 20,
            itemBuilder: (context, index) {
              return SizedBox(
                width: 100,
                height: 100,
                child: Text('Item $index'),
              );
            },
          ),
        ),
      ),
    );

    expect(scrollController.offset, 0);

    final gesture = await tester.startGesture(
      tester.getCenter(find.byType(ListView)),
      kind: PointerDeviceKind.mouse,
    );
    await gesture.moveBy(const Offset(-200, 0));
    await tester.pump();
    await gesture.moveBy(const Offset(-200, 0));
    await tester.pump();
    await gesture.up();
    await tester.pumpAndSettle();

    expect(scrollController.offset, greaterThan(0));
  });

  test(
    'Switching theme mode updates state and persists in SharedPreferences',
    () async {
      final prefs = await SharedPreferences.getInstance();
      final container = _containerWith(prefs);

      expect(container.read(themeModeProvider), ThemeMode.system);

      await container
          .read(themeModeProvider.notifier)
          .setThemeMode(ThemeMode.dark);
      expect(container.read(themeModeProvider), ThemeMode.dark);
      expect(prefs.getString('selected_theme_mode'), 'dark');

      await container
          .read(themeModeProvider.notifier)
          .setThemeMode(ThemeMode.light);
      expect(container.read(themeModeProvider), ThemeMode.light);
      expect(prefs.getString('selected_theme_mode'), 'light');
    },
  );

  test(
    'Switching locale updates state and persists in SharedPreferences',
    () async {
      final prefs = await SharedPreferences.getInstance();
      final container = _containerWith(prefs);

      expect(container.read(localeProvider), const Locale('en'));

      await container
          .read(localeProvider.notifier)
          .setLocale(const Locale('ar'));
      expect(container.read(localeProvider), const Locale('ar'));
      expect(prefs.getString('selected_locale'), 'ar');
    },
  );

  test('Loads previously saved theme and language preferences', () async {
    SharedPreferences.setMockInitialValues({
      'selected_theme_mode': 'dark',
      'selected_locale': 'en',
    });
    final prefs = await SharedPreferences.getInstance();
    final container = _containerWith(prefs);

    expect(container.read(themeModeProvider), ThemeMode.dark);
    expect(container.read(localeProvider), const Locale('en'));
  });
}
