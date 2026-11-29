import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/localization/app_localizations.dart';
import 'package:mobile/core/localization/locale_provider.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('AppTheme tests', () {
    test('lightTheme has light brightness and uses Material 3', () {
      final theme = AppTheme.lightTheme;
      expect(theme.useMaterial3, isTrue);
      expect(theme.brightness, Brightness.light);
      expect(theme.colorScheme.brightness, Brightness.light);
      expect(theme.cardTheme.elevation, 0);
    });

    test('darkTheme has dark brightness and uses Material 3', () {
      final theme = AppTheme.darkTheme;
      expect(theme.useMaterial3, isTrue);
      expect(theme.brightness, Brightness.dark);
      expect(theme.colorScheme.brightness, Brightness.dark);
      expect(theme.cardTheme.elevation, 0);
    });
  });

  group('ThemeModeNotifier tests', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('defaults to ThemeMode.system when empty', () async {
      final prefs = await SharedPreferences.getInstance();
      final notifier = ThemeModeNotifier(prefs);
      expect(notifier.state, ThemeMode.system);
    });

    test('loads saved dark mode', () async {
      SharedPreferences.setMockInitialValues({
        ThemeModeNotifier.storageKey: 'dark',
      });
      final prefs = await SharedPreferences.getInstance();
      final notifier = ThemeModeNotifier(prefs);
      expect(notifier.state, ThemeMode.dark);
    });

    test('updates mode and persists to SharedPreferences', () async {
      final prefs = await SharedPreferences.getInstance();
      final notifier = ThemeModeNotifier(prefs);
      await notifier.setThemeMode(ThemeMode.light);

      expect(notifier.state, ThemeMode.light);
      expect(prefs.getString(ThemeModeNotifier.storageKey), 'light');
    });
  });

  group('LocaleNotifier tests', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('defaults to English when empty', () async {
      final prefs = await SharedPreferences.getInstance();
      final notifier = LocaleNotifier(prefs);
      expect(notifier.state.languageCode, 'en');
    });

    test('loads saved Arabic locale', () async {
      SharedPreferences.setMockInitialValues({
        LocaleNotifier.storageKey: 'ar',
      });
      final prefs = await SharedPreferences.getInstance();
      final notifier = LocaleNotifier(prefs);
      expect(notifier.state.languageCode, 'ar');
    });

    test('loads saved English locale', () async {
      SharedPreferences.setMockInitialValues({
        LocaleNotifier.storageKey: 'en',
      });
      final prefs = await SharedPreferences.getInstance();
      final notifier = LocaleNotifier(prefs);
      expect(notifier.state.languageCode, 'en');
    });

    test('updates locale and persists to SharedPreferences', () async {
      final prefs = await SharedPreferences.getInstance();
      final notifier = LocaleNotifier(prefs);
      await notifier.setLocale(const Locale('en'));

      expect(notifier.state.languageCode, 'en');
      expect(prefs.getString(LocaleNotifier.storageKey), 'en');
    });
  });

  group('AppLocalizations tests', () {
    test('provides Arabic texts', () {
      final l10n = AppLocalizations(const Locale('ar'));
      expect(l10n.appTitle, 'متجر الأزياء العصري');
      expect(l10n.themeSection, 'وضع المظهر');
      expect(l10n.themeSystem, 'حسب النظام');
      expect(l10n.themeLight, 'فاتح');
      expect(l10n.themeDark, 'داكن');
      expect(l10n.localeSection, 'اللغة');
      expect(l10n.langArabic, 'العربية');
      expect(l10n.langEnglish, 'English');
    });

    test('provides English texts', () {
      final l10n = AppLocalizations(const Locale('en'));
      expect(l10n.appTitle, 'Modern Fashion Store');
      expect(l10n.themeSection, 'Theme Mode');
      expect(l10n.themeSystem, 'System');
      expect(l10n.themeLight, 'Light');
      expect(l10n.themeDark, 'Dark');
      expect(l10n.localeSection, 'Language');
      expect(l10n.langArabic, 'العربية');
      expect(l10n.langEnglish, 'English');
    });

    test('delegate supports ar and en', () {
      expect(AppLocalizations.delegate.isSupported(const Locale('ar')), isTrue);
      expect(AppLocalizations.delegate.isSupported(const Locale('en')), isTrue);
      expect(
        AppLocalizations.delegate.isSupported(const Locale('fr')),
        isFalse,
      );
    });

    test('AppStrings helper returns correct translation', () {
      expect(AppStrings.get('appTitle', 'ar'), 'متجر الأزياء العصري');
      expect(AppStrings.get('appTitle', 'en'), 'Modern Fashion Store');
    });
  });
}
