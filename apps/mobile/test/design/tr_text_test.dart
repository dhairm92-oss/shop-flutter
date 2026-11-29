import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mobile/core/localization/tr_text.dart';
import 'package:mobile/design/screens/login_view.dart';

Widget _app(String code, Widget child) => MaterialApp(
      locale: Locale(code),
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: Scaffold(body: child),
    );

void main() {
  testWidgets('English stays English', (tester) async {
    await tester.pumpWidget(_app('en', const TrText('Login')));
    expect(find.text('Login'), findsOneWidget);
  });

  testWidgets('Arabic shows the Arabic text', (tester) async {
    await tester.pumpWidget(_app('ar', const TrText('Login')));
    expect(find.text('تسجيل الدخول'), findsOneWidget);
    expect(find.text('Login'), findsNothing);
  });

  testWidgets('a text that is not in the table stays as it is', (tester) async {
    await tester.pumpWidget(_app('ar', const TrText('Zebra 42')));
    expect(find.text('Zebra 42'), findsOneWidget);
  });

  testWidgets('every text in the table has an Arabic that is not empty', (tester) async {
    for (final e in UiTexts.ar.entries) {
      expect(e.value.trim().isNotEmpty, isTrue, reason: e.key);
    }
  });

  testWidgets('the login screen is Arabic in Arabic mode', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(_app("ar", const LoginView()));
    expect(find.text('سجّل الدخول إلى حسابك'), findsOneWidget);
    expect(find.text('Login to your account'), findsNothing);
  });
}
