import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/app_routes.dart';
import 'package:mobile/core/localization/locale_provider.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/account_screen.dart';
import 'package:mobile/services/session_store.dart';
import 'package:shared_preferences/shared_preferences.dart';

Route<void> _route(RouteSettings settings) => MaterialPageRoute<void>(
  settings: settings,
  builder: (_) => Scaffold(body: Text('route ${settings.name}')),
);

Widget _app() => MaterialApp(home: const AccountScreen(), onGenerateRoute: _route);

/// The same app, but its theme and language follow the settings, like the real MaterialApp does.
class _SettingsApp extends ConsumerWidget {
  const _SettingsApp();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp(
      themeMode: ref.watch(themeModeProvider),
      theme: ThemeData.light(),
      darkTheme: ThemeData.dark(),
      locale: ref.watch(localeProvider),
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: const [Locale('en'), Locale('ar')],
      home: const AccountScreen(),
      onGenerateRoute: _route,
    );
  }
}

Future<void> _pump(WidgetTester tester, {bool withSettings = false}) async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  if (withSettings) {
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: const _SettingsApp(),
      ),
    );
  } else {
    await tester.pumpWidget(_app());
  }
  await tester.pumpAndSettle();
}

/// Taps a tab, lets its motion play and the screen change finish, then lets the bar's timers end.
Future<void> _tapTab(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(ValueKey(key)));
  await tester.pump(const Duration(milliseconds: 300));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('shows the account shortcuts and Log Out', (tester) async {
    await _pump(tester);
    // the title and the bar's own label
    expect(find.text('Account'), findsNWidgets(2));
    for (final text in [
      'My Details',
      'Payment Methods',
      'FAQs',
      'Help Center',
      'My Orders',
      'Notifications',
      'Address Book',
      'Logout',
    ]) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    // the bar draws Account as the selected tab
    expect(find.byKey(const ValueKey('tab-indicator')), findsOneWidget);
  });

  testWidgets('leaves the settings rows out when the app settings are not there', (tester) async {
    await _pump(tester);
    expect(find.text('Dark Mode'), findsNothing);
    expect(find.text('Language'), findsNothing);
  });

  testWidgets('My Orders opens the orders', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('account-my-orders')));
    await tester.pumpAndSettle();
    expect(find.text('route ${AppRoutes.myOrders}'), findsOneWidget);
  });

  testWidgets('Notifications and Address Book open their screens', (tester) async {
    const routes = <String, String>{
      'account-notifications': DesignRoutes.notifications,
      'account-addresses': DesignRoutes.address,
    };
    for (final entry in routes.entries) {
      await tester.pumpWidget(const SizedBox());
      await _pump(tester);
      await tester.tap(find.byKey(ValueKey(entry.key)));
      await tester.pumpAndSettle();
      expect(find.text('route ${entry.value}'), findsOneWidget, reason: entry.key);
    }
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.notifications}'), findsOneWidget);
  });

  testWidgets('the bar opens Home, Search, Saved and Cart', (tester) async {
    const tabs = <String, String>{
      'tab-home': DesignRoutes.homepage,
      'tab-search': DesignRoutes.search,
      'tab-saved': DesignRoutes.savedItems,
      'tab-cart': DesignRoutes.myCart,
    };
    for (final entry in tabs.entries) {
      await tester.pumpWidget(const SizedBox());
      await _pump(tester);
      await _tapTab(tester, entry.key);
      expect(find.text('route ${entry.value}'), findsOneWidget, reason: entry.key);
      await tester.pump(const Duration(seconds: 2));
    }
  });

  testWidgets('Log Out forgets the session and opens Login', (tester) async {
    SharedPreferences.setMockInitialValues(<String, Object>{'session_jwt': 'abc'});
    await tester.runAsync(() async => expect(await SessionStore.isSignedIn(), isTrue));
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('account-logout')));
    await tester.pumpAndSettle();
    expect(find.text('Logout?'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('account-logout-yes')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    expect(find.text('route ${DesignRoutes.login}'), findsOneWidget);
    await tester.runAsync(() async => expect(await SessionStore.isSignedIn(), isFalse));
  });

  testWidgets('the Dark Mode row switches the app between light and dark', (tester) async {
    await _pump(tester, withSettings: true);
    final container = ProviderScope.containerOf(tester.element(find.byType(AccountScreen)));
    expect(container.read(themeModeProvider), ThemeMode.system);
    expect(find.text('Dark Mode'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('account-dark-mode')));
    await tester.pumpAndSettle();
    expect(container.read(themeModeProvider), ThemeMode.dark);
    await tester.tap(find.byKey(const ValueKey('account-dark-mode')));
    await tester.pumpAndSettle();
    expect(container.read(themeModeProvider), ThemeMode.light);
  });

  testWidgets('the Language row switches between English and Arabic', (tester) async {
    await _pump(tester, withSettings: true);
    final container = ProviderScope.containerOf(tester.element(find.byType(AccountScreen)));
    expect(container.read(localeProvider).languageCode, 'en');
    expect(find.text('English'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const ValueKey('account-language')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('account-language')));
    await tester.pumpAndSettle();
    expect(container.read(localeProvider).languageCode, 'ar');
    expect(find.text('العربية'), findsOneWidget);
    await tester.ensureVisible(find.byKey(const ValueKey('account-language')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('account-language')));
    await tester.pumpAndSettle();
    expect(container.read(localeProvider).languageCode, 'en');
  });

  testWidgets('No, Cancel closes the Logout question and stays signed in', (tester) async {
    await _pump(tester);
    await tester.tap(find.byKey(const ValueKey('account-logout')));
    await tester.pumpAndSettle();
    expect(find.text('Are you sure you want to logout?'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('account-logout-no')));
    await tester.pumpAndSettle();
    expect(find.text('Logout?'), findsNothing);
    expect(find.byKey(const ValueKey('account-list')), findsOneWidget);
  });
}
