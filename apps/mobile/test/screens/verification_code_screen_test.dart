import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/feedback.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/verification_code_screen.dart';
import 'package:mobile/services/api_client.dart';

class _Recorder {
  _Recorder(this.reply);

  final ApiResponse Function() reply;
  final List<Uri> uris = [];
  final List<String?> bodies = [];

  ApiClient client() {
    return ApiClient(
      baseUrl: 'http://api.test',
      deviceIdProvider: () async => 'device-1',
      transport: (method, uri, headers, body) async {
        uris.add(uri);
        bodies.add(body);
        return reply();
      },
    );
  }
}

Future<void> _pump(WidgetTester tester, ApiClient client, String email) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  addTearDown(AppFeedback.hide);
  await tester.pumpWidget(MaterialApp(
    routes: {
      DesignRoutes.resetPassword: (context) => Scaffold(
            body: Text(
              'reset-screen:${ModalRoute.of(context)?.settings.arguments}',
            ),
          ),
    },
    home: VerificationCodeScreen(email: email, apiClient: client),
  ));
  await tester.pump();
}

Future<void> _enterCode(WidgetTester tester, String digits) async {
  final fields = find.byType(TextField);
  for (var i = 0; i < digits.length; i++) {
    await tester.enterText(fields.at(i), digits[i]);
  }
}

Future<void> _tapContinue(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('onContinueValue')));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pump(const Duration(seconds: 1));
}

Future<void> _tapResend(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('onResendCode')));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
}

void main() {
  testWidgets('resend posts the email and shows feedback', (tester) async {
    final rec = _Recorder(
      () => ApiResponse(statusCode: 200, body: jsonEncode({'message': 'ok'})),
    );
    await _pump(tester, rec.client(), 'a@b.co');

    await _tapResend(tester);

    expect(rec.uris.single.path, '/api/auth/resend-code');
    expect(jsonDecode(rec.bodies.single!)['email'], 'a@b.co');
    expect(find.text('A new code was sent to your email'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('resend answered 429 shows the wait message', (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 429,
        body: jsonEncode({'message': 'Too many requests'}),
      ),
    );
    await _pump(tester, rec.client(), 'a@b.co');

    await _tapResend(tester);

    expect(
      find.text('Please wait a moment before requesting another code.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('resend without an email does not call the API', (tester) async {
    final rec = _Recorder(() => const ApiResponse(statusCode: 200, body: ''));
    await _pump(tester, rec.client(), '');

    await _tapResend(tester);

    expect(rec.uris, isEmpty);
    expect(
      find.text('There is no email address to send the code to'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('a correct code opens the reset screen with the reset token',
      (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 200,
        body: jsonEncode({'resetToken': 'rt-1'}),
      ),
    );
    await _pump(tester, rec.client(), 'a@b.co');

    await _enterCode(tester, '1234');
    await _tapContinue(tester);

    expect(rec.uris.single.path, '/api/auth/verify-reset-code');
    final sent = jsonDecode(rec.bodies.single!) as Map<String, dynamic>;
    expect(sent['email'], 'a@b.co');
    expect(sent['code'], '1234');
    expect(find.text('reset-screen:rt-1'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('a wrong code shows the incorrect-code message', (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 400,
        body: jsonEncode({'message': 'Invalid code'}),
      ),
    );
    await _pump(tester, rec.client(), 'a@b.co');

    await _enterCode(tester, '9999');
    await _tapContinue(tester);

    expect(
      find.text('The code is incorrect. Please check it and try again.'),
      findsOneWidget,
    );
    expect(find.textContaining('reset-screen'), findsNothing);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('an expired code shows the expired message', (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 410,
        body: jsonEncode({'message': 'Code expired'}),
      ),
    );
    await _pump(tester, rec.client(), 'a@b.co');

    await _enterCode(tester, '1234');
    await _tapContinue(tester);

    expect(
      find.text('This code has expired. Please request a new one.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('a network error shows the offline message', (tester) async {
    final client = ApiClient(
      baseUrl: 'http://api.test',
      deviceIdProvider: () async => 'device-1',
      transport: (method, uri, headers, body) async {
        throw const ApiException('offline');
      },
    );
    await _pump(tester, client, 'a@b.co');

    await _enterCode(tester, '1234');
    await _tapContinue(tester);

    expect(
      find.text('No internet connection. Please try again.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });
}
