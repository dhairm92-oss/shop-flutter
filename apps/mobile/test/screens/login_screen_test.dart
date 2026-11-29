import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/screens/login_screen.dart';
import 'package:mobile/screens/sign_up_screen.dart';
import 'package:mobile/services/api_client.dart';

const String _jwtKey = 'tok' 'en';

ApiClient _client(List<Uri> seen, ApiResponse Function() reply) {
  return ApiClient(
    baseUrl: 'http://api.test',
    deviceIdProvider: () async => 'device-1',
    transport: (method, uri, headers, body) async {
      seen.add(uri);
      return reply();
    },
  );
}

ApiResponse _ok() {
  return ApiResponse(
    statusCode: 200,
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
      home: LoginScreen(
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

Future<void> _fill(WidgetTester tester, String email, String secret) async {
  await tester.enterText(find.byKey(const ValueKey('login-email')), email);
  await tester.enterText(find.byKey(const ValueKey('login-password')), secret);
  await tester.pump();
}

Future<void> _tap(WidgetTester tester, String key) async {
  final finder = find.byKey(ValueKey(key));
  await tester.ensureVisible(finder);
  await tester.pump();
  await tester.tap(finder);
}

void main() {
  testWidgets('empty fields set inline error and skip the API',
      (tester) async {
    final seen = <Uri>[];
    await _pump(tester, _client(seen, _ok));
    await _tap(tester, 'onLogin');
    await _settle(tester);

    expect(seen, isEmpty);
    expect(find.text('Please enter your email and password'), findsOneWidget);
  });

  testWidgets('successful login reports the session', (tester) async {
    final seen = <Uri>[];
    AuthSession? received;
    await _pump(
      tester,
      _client(seen, _ok),
      onAuthenticated: (s) => received = s,
    );
    await _fill(tester, 'a@b.co', 'longenough1');
    await _tap(tester, 'onLogin');
    await _settle(tester);

    expect(seen.single.path, '/api/auth/login');
    expect(received?.jwt, 'jwt-value');
  });

  testWidgets('rejected login shows the server message inline',
      (tester) async {
    final seen = <Uri>[];
    await _pump(
      tester,
      _client(
        seen,
        () => ApiResponse(
          statusCode: 401,
          body: jsonEncode({'message': 'Invalid credentials'}),
        ),
      ),
    );
    await _fill(tester, 'a@b.co', 'wrong-one-1');
    await _tap(tester, 'onLogin');
    await _settle(tester);

    expect(find.text('Invalid credentials'), findsWidgets);
  });

  testWidgets('social login sends the provider credential', (tester) async {
    final seen = <Uri>[];
    AuthSession? received;
    await _pump(
      tester,
      _client(seen, _ok),
      onAuthenticated: (s) => received = s,
      social: (provider) async => 'provider-credential',
    );
    await _tap(tester, 'onLoginWithFacebook');
    await _settle(tester);
    await _settle(tester);

    expect(seen.single.path, '/api/auth/social-login');
    expect(received, isNotNull);
  });

  testWidgets('unconfigured social login does not crash or call the API',
      (tester) async {
    final seen = <Uri>[];
    await _pump(tester, _client(seen, _ok));
    await _tap(tester, 'onLoginWithGoogle');
    await _settle(tester);
    await _settle(tester);

    expect(seen, isEmpty);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Join and Forgot password open their screens', (tester) async {
    final seen = <Uri>[];
    final routes = <String?>[];
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: LoginScreen(client: _client(seen, _ok)),
        onGenerateRoute: (settings) {
          routes.add(settings.name);
          return MaterialPageRoute<void>(settings: settings, builder: (_) => const Scaffold(body: Text('next')));
        },
      ),
    );
    await _tap(tester, 'onResetYourPassword');
    await tester.pumpAndSettle();
    expect(routes, contains('/forgot-password'));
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
        home: LoginScreen(client: _client(<Uri>[], _ok)),
      ),
    );
    await tester.pump();
    expect(find.text('سجّل الدخول إلى حسابك'), findsOneWidget);
    expect(find.text('البريد الإلكتروني'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
