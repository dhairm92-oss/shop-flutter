import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/reset_password_screen.dart';
import 'package:mobile/services/api_client.dart';

typedef _Reply = Future<ApiResponse> Function();

class _Recorder {
  _Recorder([_Reply? reply])
      : _reply = reply ??
            (() async => ApiResponse(
                  statusCode: 200,
                  body: jsonEncode({'message': 'ok'}),
                ));

  final _Reply _reply;
  final List<Uri> uris = [];
  final List<String?> bodies = [];

  ApiClient client() {
    return ApiClient(
      baseUrl: 'http://api.test',
      deviceIdProvider: () async => 'device-1',
      transport: (method, uri, headers, body) async {
        uris.add(uri);
        bodies.add(body);
        return _reply();
      },
    );
  }
}

Future<void> _setUpView(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient client, {
  String code = '1234',
}) async {
  await _setUpView(tester);
  await tester.pumpWidget(MaterialApp(
    home: ResetPasswordScreen(resetCode: code, apiClient: client),
  ));
  await tester.pump();
}

Future<void> _fill(WidgetTester tester, String first, String second) async {
  final fields = find.byType(TextField);
  await tester.enterText(fields.at(0), first);
  await tester.enterText(fields.at(1), second);
  await tester.pump();
}

Future<void> _submit(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('onContinueValue')).first);
  await tester.pump();
  await tester.pump();
}

/// Lets the toast and the field shake finish so no timer is left pending.
Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 1));
  await tester.pump(const Duration(seconds: 4));
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  testWidgets('mismatching passwords never reach the API', (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client());

    await _fill(tester, 'Passw0rd!x', 'Different1!');
    await _submit(tester);
    await _drain(tester);

    expect(rec.uris, isEmpty);
    expect(find.text('Password Changed!'), findsNothing);
  });

  testWidgets('too short passwords never reach the API', (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client());

    await _fill(tester, 'abc', 'abc');
    await _submit(tester);
    await _drain(tester);

    expect(rec.uris, isEmpty);
  });

  testWidgets('a missing reset code never reaches the API', (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client(), code: '');

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await _drain(tester);

    expect(rec.uris, isEmpty);
  });

  testWidgets('valid passwords call the reset route and show the result',
      (tester) async {
    final rec = _Recorder();
    await _pump(tester, rec.client());

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));

    expect(rec.uris.single.path, '/api/auth/reset-password');
    // the "Password Changed!" dialog drawn in Figma
    expect(find.text('Password Changed!'), findsWidgets);
    await _drain(tester);
  });

  testWidgets('the resetToken from the route arguments is sent with the new password',
      (tester) async {
    final rec = _Recorder();
    await _setUpView(tester);
    final client = rec.client();
    await tester.pumpWidget(MaterialApp(
      initialRoute: '/',
      onGenerateRoute: (settings) => MaterialPageRoute<void>(
        settings: const RouteSettings(
          name: '/',
          arguments: {'resetToken': 'reset-ref-1'},
        ),
        builder: (_) => ResetPasswordScreen(apiClient: client),
      ),
    ));
    await tester.pump();

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));

    final sent = jsonDecode(rec.bodies.single!) as Map<String, dynamic>;
    expect(sent['resetToken'], 'reset-ref-1');
    expect(sent['newPassword'], 'Passw0rd!x');
    expect(find.text('Password Changed!'), findsWidgets);
    await _drain(tester);
  });

  testWidgets('an expired or wrong code shows a bilingual-ready message',
      (tester) async {
    final rec = _Recorder(() async => ApiResponse(
          statusCode: 400,
          body: jsonEncode({'message': 'Invalid code'}),
        ));
    await _pump(tester, rec.client());

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));

    expect(rec.uris, hasLength(1));
    expect(
      find.text(
          'The reset code is invalid or has expired, please request a new one'),
      findsOneWidget,
    );
    expect(find.text('Password Changed!'), findsNothing);
    await _drain(tester);
  });

  testWidgets('a rate limited answer asks the user to wait', (tester) async {
    final rec = _Recorder(() async => ApiResponse(
          statusCode: 429,
          body: jsonEncode({'message': 'Too many requests'}),
        ));
    await _pump(tester, rec.client());

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Please wait a moment before trying again.'),
        findsOneWidget);
    expect(find.text('Password Changed!'), findsNothing);
    await _drain(tester);
  });

  testWidgets('a network error shows the offline message', (tester) async {
    final rec = _Recorder(() async => throw const SocketException('offline'));
    await _pump(tester, rec.client());

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('No internet connection. Please try again.'),
        findsOneWidget);
    expect(find.text('Password Changed!'), findsNothing);
    await _drain(tester);
  });

  testWidgets('the Login button opens the login route and clears the stack',
      (tester) async {
    final rec = _Recorder();
    await _setUpView(tester);
    final client = rec.client();
    await tester.pumpWidget(MaterialApp(
      initialRoute: '/',
      onGenerateRoute: (settings) {
        if (settings.name == DesignRoutes.login) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const SizedBox(key: ValueKey('login-page')),
          );
        }
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) =>
              ResetPasswordScreen(resetCode: '1234', apiClient: client),
        );
      },
    ));
    await tester.pump();

    await _fill(tester, 'Passw0rd!x', 'Passw0rd!x');
    await _submit(tester);
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Password Changed!'), findsWidgets);

    await tester.tap(find.byKey(const ValueKey('onLogin')).first);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));

    expect(find.byKey(const ValueKey('login-page')), findsOneWidget);
    expect(find.byType(ResetPasswordScreen), findsNothing);
    await _drain(tester);
  });
}
