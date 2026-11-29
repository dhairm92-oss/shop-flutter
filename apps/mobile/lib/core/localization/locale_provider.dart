import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

final localeProvider = StateNotifierProvider<LocaleNotifier, Locale>((ref) {
  final prefs = ref.watch(sharedPreferencesProvider);
  return LocaleNotifier(prefs);
});

class LocaleNotifier extends StateNotifier<Locale> {
  LocaleNotifier(this._prefs) : super(_loadLocale(_prefs));

  final SharedPreferences _prefs;
  static const String storageKey = 'selected_locale';

  /// English by default, matching the Figma design; Arabic only when it was
  /// chosen and saved. (The full Arabic translation comes later.)
  static Locale _loadLocale(SharedPreferences prefs) {
    final code = prefs.getString(storageKey);
    if (code == 'ar') {
      return const Locale('ar');
    }
    return const Locale('en');
  }

  Future<void> setLocale(Locale locale) async {
    state = locale;
    await _prefs.setString(storageKey, locale.languageCode);
  }
}
