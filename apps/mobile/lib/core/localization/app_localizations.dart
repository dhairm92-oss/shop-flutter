import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

class AppLocalizations {
  AppLocalizations(this.locale);

  final Locale locale;

  static const List<Locale> supportedLocales = [
    Locale('ar'),
    Locale('en'),
  ];

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  static AppLocalizations of(BuildContext context) {
    final instance =
        Localizations.of<AppLocalizations>(context, AppLocalizations);
    return instance ?? AppLocalizations(const Locale('ar'));
  }

  static final Map<String, Map<String, String>> _localizedValues = {
    'ar': {
      'appTitle': 'متجر الأزياء العصري',
      'themeSection': 'وضع المظهر',
      'themeSystem': 'حسب النظام',
      'themeLight': 'فاتح',
      'themeDark': 'داكن',
      'localeSection': 'اللغة',
      'langArabic': 'العربية',
      'langEnglish': 'English',
      'previewTitle': 'معاينة الثيم والتخطيط',
      'previewDescription':
          'تطبيق متجر الأزياء مبني بنظام Material 3 ويدعم تبديل الثيمات واللغات بالكامل بدون ألوان ثابتة.',
      'dirNotice': 'الاتجاه الحالي: من اليمين إلى اليسار (RTL)',
    },
    'en': {
      'appTitle': 'Modern Fashion Store',
      'themeSection': 'Theme Mode',
      'themeSystem': 'System',
      'themeLight': 'Light',
      'themeDark': 'Dark',
      'localeSection': 'Language',
      'langArabic': 'العربية',
      'langEnglish': 'English',
      'previewTitle': 'Theme and Layout Preview',
      'previewDescription':
          'Fashion store mobile app built on Material 3 with full dynamic theming and RTL/LTR localization.',
      'dirNotice': 'Current Direction: Left to Right (LTR)',
    },
  };

  String _translate(String key) {
    final langCode = locale.languageCode;
    return _localizedValues[langCode]?[key] ??
        _localizedValues['ar']?[key] ??
        key;
  }

  String get appTitle => _translate('appTitle');
  String get themeSection => _translate('themeSection');
  String get themeSystem => _translate('themeSystem');
  String get themeLight => _translate('themeLight');
  String get themeDark => _translate('themeDark');
  String get localeSection => _translate('localeSection');
  String get langArabic => _translate('langArabic');
  String get langEnglish => _translate('langEnglish');
  String get previewTitle => _translate('previewTitle');
  String get previewDescription => _translate('previewDescription');
  String get dirNotice => _translate('dirNotice');
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) {
    return ['ar', 'en'].contains(locale.languageCode);
  }

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(AppLocalizations(locale));
  }

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppLocalizations> old) {
    return false;
  }
}

class AppStrings {
  static String get(String key, String langCode) {
    return AppLocalizations(Locale(langCode))._translate(key);
  }
}
