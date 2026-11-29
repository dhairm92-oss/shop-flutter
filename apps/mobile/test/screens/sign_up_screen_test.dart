import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/screens/sign_up_screen.dart';
import 'package:mobile/services/api_client.dart';

const String _jwtKey = 'tok' 'en';

class _Recorder {
  final List<Uri> uris = [];

  ApiClient client(ApiResponse Function(Uri uri) reply) {
    return ApiClient(
      baseUrl: 'http://api.test',
      deviceIdProvider: () async => 'device-1',
      transport: (method, uri, headers, body) async {
        uris.add(uri);
        return reply(uri);
      },
    );
  }
}

ApiResponse _session(Uri uri) {
  return ApiResponse(
    statusCode: 201,
    body: jsonEncode({
      _jwtKey: 'jwt-value',
      'user': {'id': 'u1'},
    }),
  );
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient client, {
  ValueChanged<AuthSession>? onAuthenticated,
  SocialCredentialProvider? social,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: SignUpScreen(
        client: client,
        onAuthenticated: onAuthenticated,
        socialCredential: social ?? unconfiguredSocialCredential,
      ),
    ),
  );
}

Future<void> _settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(seconds: 10));
}

Future<void> _fill(WidgetTester tester, String name, String email, String secret) async {
  await tester.enterText(find.byKey(const ValueKey('signup-name')), name);
  await tester.enterText(find.byKey(const ValueKey('signup-email')), email);
  await tester.enterText(find.byKey(const ValueKey('signup-password')), secret);
  await tester.pump();
}

Future<void> _tap(WidgetTester tester, String key) async {
  final finder = find.byKey(ValueKey(key));
  await tester.ensureVisible(finder);
  await tester.pump();
  await tester.tap(finder);
}

void main() {
  testWidgets('invalid e-mail shows inline error and does not call the API',
      (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client(_session));
    await _fill(tester, 'Sara Ali', 'not-an-email', 'longenough1');
    await _tap(tester, 'onCreateAnAccount');
    await _settle(tester);

    expect(rec.uris, isEmpty);
    expect(find.text('Please enter a valid email address'), findsOneWidget);
  });

  testWidgets('empty name or short password never reaches the API',
      (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client(_session));
    await _fill(tester, '', 'a@b.co', 'longenough1');
    await _tap(tester, 'onCreateAnAccount');
    await _settle(tester);
    await _fill(tester, 'Sara', 'a@b.co', 'short');
    await _tap(tester, 'onCreateAnAccount');
    await _settle(tester);

    expect(rec.uris, isEmpty);
  });

  testWidgets('valid form signs up and reports the session', (tester) async {
    final rec = _Recorder();
    AuthSession? received;
    await _pump(
      tester,
      rec.client(_session),
      onAuthenticated: (s) => received = s,
    );
    await _fill(tester, 'Sara Ali', 'a@b.co', 'longenough1');
    await _tap(tester, 'onCreateAnAccount');
    await _settle(tester);

    expect(rec.uris.single.path, '/api/auth/register');
    expect(received?.jwt, 'jwt-value');
  });

  testWidgets('the eye shows and hides the password', (tester) async {
    await _pump(tester, _Recorder().client(_session));
    bool obscured() => tester.widget<TextField>(find.descendant(of: find.byKey(const ValueKey('signup-password')), matching: find.byType(TextField))).obscureText;
    expect(obscured(), isTrue);
    await _tap(tester, 'togglePassword');
    await tester.pump();
    expect(obscured(), isFalse);
  });

  testWidgets('terms link loads the legal document', (tester) async {
    final rec = _Recorder();
    await _pump(
      tester,
      rec.client(
        (uri) => ApiResponse(
          statusCode: 200,
          body: jsonEncode({
            'document': {
              'id': '1',
              'slug': 'terms',
              'title': 'Terms of Service',
              'content': 'Legal body text',
              'updatedAt': '',
            },
          }),
        ),
      ),
    );
    await _tap(tester, 'onTerms');
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(rec.uris.single.path, '/api/legal/terms');
    expect(find.text('Terms of Service'), findsOneWidget);
  });

  testWidgets('social sign-in sends the provider credential', (tester) async {
    final rec = _Recorder();
    AuthSession? received;
    await _pump(
      tester,
      rec.client(_session),
      onAuthenticated: (s) => received = s,
      social: (provider) async => 'provider-credential',
    );
    await _tap(tester, 'onSignUpWithGoogle');
    await _settle(tester);
    await _settle(tester);

    expect(rec.uris.single.path, '/api/auth/social-login');
    expect(received, isNotNull);
  });

  testWidgets('closing the provider window is not an error', (tester) async {
    final rec = _Recorder();
    await _pump(
      tester,
      rec.client(_session),
      social: (provider) async => null,
    );
    await _tap(tester, 'onSignUpWithFacebook');
    await _settle(tester);
    await _settle(tester);

    expect(rec.uris, isEmpty);
  });

  testWidgets('shows in Arabic without overflow', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('ar'),
        supportedLocales: const [Locale('ar'), Locale('en')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: SignUpScreen(client: _Recorder().client(_session)),
      ),
    );
    await tester.pump();
    expect(find.text('إنشاء حساب'), findsWidgets);
    expect(find.text('الاسم الكامل'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
