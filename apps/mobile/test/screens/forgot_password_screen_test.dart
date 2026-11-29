import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/feedback.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/screens/forgot_password_screen.dart';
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

Future<void> _pump(WidgetTester tester, ApiClient client) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  addTearDown(AppFeedback.hide);
  await tester.pumpWidget(MaterialApp(
    routes: {
      DesignRoutes.verificationCode: (context) => Scaffold(
            body: Text(
              'code-screen:${ModalRoute.of(context)?.settings.arguments}',
            ),
          ),
    },
    home: ForgotPasswordScreen(apiClient: client),
  ));
  await tester.pump();
}

Future<void> _submit(WidgetTester tester, String email) async {
  await tester.enterText(find.byType(TextField), email);
  await tester.tap(find.byKey(const ValueKey('onSendCode')));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  testWidgets('sends the code and opens the verification screen with the email',
      (tester) async {
    final rec = _Recorder(
      () => ApiResponse(statusCode: 200, body: jsonEncode({'message': 'ok'})),
    );
    await _pump(tester, rec.client());

    await _submit(tester, 'a@b.co');

    expect(rec.uris.single.path, '/api/auth/forgot-password');
    expect(jsonDecode(rec.bodies.single!)['email'], 'a@b.co');
    expect(find.text('code-screen:a@b.co'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('an invalid email does not call the API', (tester) async {
    final rec = _Recorder(() => const ApiResponse(statusCode: 200, body: ''));
    await _pump(tester, rec.client());

    await _submit(tester, 'not-an-email');

    expect(rec.uris, isEmpty);
    expect(find.text('Please enter a valid email address'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('a server error shows its message and stays on the screen',
      (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 404,
        body: jsonEncode({'message': 'Account not found'}),
      ),
    );
    await _pump(tester, rec.client());

    await _submit(tester, 'a@b.co');

    expect(find.text('Account not found'), findsOneWidget);
    expect(find.textContaining('code-screen'), findsNothing);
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
    await _pump(tester, client);

    await _submit(tester, 'a@b.co');

    expect(
      find.text('No internet connection. Please try again.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('a 429 answer shows the wait message', (tester) async {
    final rec = _Recorder(
      () => ApiResponse(
        statusCode: 429,
        body: jsonEncode({'message': 'Too many requests'}),
      ),
    );
    await _pump(tester, rec.client());

    await _submit(tester, 'a@b.co');

    expect(
      find.text('Please wait a moment before requesting another code.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(seconds: 5));
  });
}
