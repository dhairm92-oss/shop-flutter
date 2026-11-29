import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/account_routes.dart';
import 'package:mobile/screens/account_screen.dart';
import 'package:mobile/screens/customer_service_screen.dart';
import 'package:mobile/screens/new_card_screen.dart';
import 'package:mobile/services/card_store.dart';
import 'package:mobile/screens/faqs_screen.dart';
import 'package:mobile/screens/help_center_screen.dart';
import 'package:mobile/screens/my_details_screen.dart';
import 'package:mobile/screens/payment_methods_screen.dart';
import 'package:mobile/services/session_store.dart';
import 'package:shared_preferences/shared_preferences.dart';

Route<void> _route(RouteSettings settings) => MaterialPageRoute<void>(
  settings: settings,
  builder: (_) => Scaffold(body: Text('route ${settings.name}')),
);

Future<void> _show(WidgetTester tester, Widget screen) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(MaterialApp(home: screen, onGenerateRoute: _route));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues(<String, Object>{}));

  testWidgets('the four Account rows open their pages', (tester) async {
    const rows = <String, String>{
      'account-my-details': AccountRoutes.myDetails,
      'account-payment': AccountRoutes.paymentMethods,
      'account-faqs': AccountRoutes.faqs,
      'account-help': AccountRoutes.helpCenter,
    };
    for (final entry in rows.entries) {
      await tester.pumpWidget(const SizedBox());
      await _show(tester, const AccountScreen());
      await tester.tap(find.byKey(ValueKey(entry.key)));
      await tester.pumpAndSettle();
      expect(find.text('route ${entry.value}'), findsOneWidget, reason: entry.key);
    }
  });

  testWidgets('My Details shows the saved name, email and join date', (tester) async {
    await tester.runAsync(
      () => SessionStore.save('jwt', user: {'name': 'Sara Ali', 'email': 'sara@example.com', 'createdAt': '2026-03-09T10:00:00.000Z', 'role': 'CUSTOMER'}),
    );
    await _show(tester, const MyDetailsScreen());
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    expect(find.text('Sara Ali'), findsOneWidget);
    expect(find.text('sara@example.com'), findsOneWidget);
    expect(find.text('2026-03-09'), findsOneWidget);
    // the role is not shown
    expect(find.text('CUSTOMER'), findsNothing);
  });

  testWidgets('My Details shows a dash when nothing was saved', (tester) async {
    await _show(tester, const MyDetailsScreen());
    expect(find.text('—'), findsNWidgets(3));
  });

  testWidgets('the user is forgotten at Log Out', (tester) async {
    await tester.runAsync(() async {
      await SessionStore.save('jwt', user: {'name': 'Sara'});
      expect((await SessionStore.user())?['name'], 'Sara');
      await SessionStore.clear();
      expect(await SessionStore.user(), isNull);
    });
  });

  testWidgets('Payment Method shows no cards at first, Cash as available and Pay as coming soon', (tester) async {
    await _show(tester, const PaymentMethodsScreen());
    expect(find.byKey(const ValueKey('payment-no-cards')), findsOneWidget);
    expect(find.byKey(const ValueKey('payment-add-card')), findsOneWidget);
    expect(find.byKey(const ValueKey('payment-cash')), findsOneWidget);
    expect(find.text('Available'), findsOneWidget);
    expect(find.text('Coming soon'), findsOneWidget);
  });

  testWidgets('Payment Method lists the saved cards, the first is the default and a tap changes it', (tester) async {
    await tester.runAsync(() async {
      await CardStore.add(brand: 'VISA', last4: '2512', expiry: '07/30');
      await CardStore.add(brand: 'Mastercard', last4: '5421', expiry: '08/31');
    });
    await _show(tester, const PaymentMethodsScreen());
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    expect(find.text('**** 2512'), findsOneWidget);
    expect(find.text('**** 5421'), findsOneWidget);
    expect(find.text('Default'), findsOneWidget);
    final cards = await tester.runAsync(CardStore.load);
    await tester.tap(find.byKey(ValueKey('card-row-${cards![1].id}')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    final after = await tester.runAsync(CardStore.defaultCard);
    expect(after!.last4, '5421');
  });

  testWidgets('a saved card can be removed', (tester) async {
    await tester.runAsync(() => CardStore.add(brand: 'VISA', last4: '2512', expiry: '07/30'));
    await _show(tester, const PaymentMethodsScreen());
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    final cards = await tester.runAsync(CardStore.load);
    await tester.tap(find.byKey(ValueKey('card-remove-${cards!.first.id}')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('card-remove-yes')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    expect(find.text('**** 2512'), findsNothing);
    expect(find.byKey(const ValueKey('payment-no-cards')), findsOneWidget);
  });

  testWidgets('New Card keeps Add Card off until the card is valid, then saves only the last 4 digits', (tester) async {
    // opened on top of another page, like in the app (the screen closes itself after Thanks)
    await _show(tester, const Scaffold(body: Text('home')));
    tester.state<NavigatorState>(find.byType(Navigator)).push(MaterialPageRoute<void>(builder: (_) => const NewCardScreen()));
    await tester.pumpAndSettle();
    Color? addColor() => ((tester.widget<Container>(find.descendant(of: find.byKey(const ValueKey('card-add')), matching: find.byType(Container))).decoration) as BoxDecoration).color;
    final off = addColor();
    // a number that fails the Luhn check
    await tester.enterText(find.byKey(const ValueKey('card-number')), '4242424242424241');
    await tester.enterText(find.byKey(const ValueKey('card-expiry')), '0730');
    await tester.enterText(find.byKey(const ValueKey('card-cvc')), '345');
    await tester.pump();
    expect(find.text('This card number is not valid'), findsOneWidget);
    expect(addColor(), off);
    // the right number
    await tester.enterText(find.byKey(const ValueKey('card-number')), '4242424242424242');
    await tester.pump();
    expect(find.text('This card number is not valid'), findsNothing);
    expect(find.text('4242 4242 4242 4242'), findsOneWidget);
    expect(addColor(), isNot(off));
    await tester.tap(find.byKey(const ValueKey('card-add')));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('card-added-dialog')), findsOneWidget);
    expect(find.text('Your new card has been added.'), findsOneWidget);
    final saved = await tester.runAsync(CardStore.load);
    expect(saved!.single.last4, '4242');
    expect(saved.single.brand, 'VISA');
    // the full number is nowhere in what was written
    final prefs = await tester.runAsync(SharedPreferences.getInstance);
    expect(prefs!.getString('saved_cards'), isNot(contains('4242424242424242')));
    await tester.tap(find.byKey(const ValueKey('card-added-thanks')));
    await tester.pumpAndSettle();
    expect(find.text('home'), findsOneWidget);
  });

  test('CardRules: brand, Luhn, expiry and security code', () {
    expect(CardRules.brandOf('4242 4242'), 'VISA');
    expect(CardRules.brandOf('5555555555554444'), 'Mastercard');
    expect(CardRules.brandOf('378282246310005'), 'Amex');
    expect(CardRules.numberOk('4242 4242 4242 4242'), isTrue);
    expect(CardRules.numberOk('4242 4242 4242 4241'), isFalse);
    expect(CardRules.numberOk('378282246310005'), isTrue);
    final now = DateTime(2026, 11, 8);
    expect(CardRules.expiryOk('11/26', now: now), isTrue);
    expect(CardRules.expiryOk('10/26', now: now), isFalse);
    expect(CardRules.expiryOk('13/30', now: now), isFalse);
    expect(CardRules.expiryOk('0730', now: now), isFalse);
    expect(CardRules.cvcOk('123', 'VISA'), isTrue);
    expect(CardRules.cvcOk('1234', 'VISA'), isFalse);
    expect(CardRules.cvcOk('1234', 'Amex'), isTrue);
  });

  testWidgets('a card added twice is saved once', (tester) async {
    final results = await tester.runAsync(() async => [
      await CardStore.add(brand: 'VISA', last4: '2512', expiry: '07/30'),
      await CardStore.add(brand: 'VISA', last4: '2512', expiry: '07/30'),
    ]);
    expect(results, [true, false]);
  });

  testWidgets('Customer Service greets, sends a message and answers once, saying it is automated', (tester) async {
    await _show(tester, const CustomerServiceScreen());
    expect(find.text('Customer Service'), findsOneWidget);
    expect(find.text('Hello! How can we help you today?'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('chat-input')), 'Where is my order?');
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('chat-send')));
    await tester.pump();
    expect(find.text('Where is my order?'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Automated reply'), findsOneWidget);
    // a second message gets no second automatic answer
    await tester.enterText(find.byKey(const ValueKey('chat-input')), 'Thanks');
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('chat-send')));
    await tester.pump(const Duration(seconds: 1));
    expect(find.textContaining('Automated reply'), findsOneWidget);
  });

  testWidgets('Help Center opens Customer Service', (tester) async {
    await _show(tester, const HelpCenterScreen());
    await tester.tap(find.byKey(const ValueKey('help-chat')));
    await tester.pumpAndSettle();
    expect(find.text('route ${AccountRoutes.customerService}'), findsOneWidget);
  });

  testWidgets('a FAQ opens and closes with a tap', (tester) async {
    await _show(tester, const FaqsScreen());
    expect(find.byKey(const ValueKey('faq-answer-0')), findsNothing);
    await tester.tap(find.byKey(const ValueKey('faq-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('faq-answer-0')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('faq-0')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('faq-answer-0')), findsNothing);
  });

  testWidgets('Help Center opens the FAQs and My Orders', (tester) async {
    const rows = <String, String>{'help-faqs': AccountRoutes.faqs, 'help-orders': '/my-orders'};
    for (final entry in rows.entries) {
      await tester.pumpWidget(const SizedBox());
      await _show(tester, const HelpCenterScreen());
      await tester.tap(find.byKey(ValueKey(entry.key)));
      await tester.pumpAndSettle();
      expect(find.text('route ${entry.value}'), findsOneWidget, reason: entry.key);
    }
  });

  testWidgets('tapping the email copies it', (tester) async {
    String? copied;
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied = (call.arguments as Map)['text'] as String?;
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    await _show(tester, const HelpCenterScreen());
    await tester.tap(find.byKey(const ValueKey('help-email')));
    await tester.pump(const Duration(milliseconds: 100));
    expect(copied, isNotNull);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('the back arrow leaves the page', (tester) async {
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const FaqsScreen())),
            child: const Text('open'),
          ),
        ),
      ),
    ));
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byType(FaqsScreen), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('page-back')));
    await tester.pumpAndSettle();
    expect(find.byType(FaqsScreen), findsNothing);
  });
}
