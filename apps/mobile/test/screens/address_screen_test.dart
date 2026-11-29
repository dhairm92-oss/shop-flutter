import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/address_view.dart';
import 'package:mobile/screens/address_screen.dart';
import 'package:mobile/services/api_client.dart';

const _home = StoreAddress(
  id: 'a1',
  title: 'Home',
  fullAddress: '925 S Chugach St',
  isDefault: true,
);
const _office = StoreAddress(id: 'a2', title: 'Office', fullAddress: '2438 6th Ave');
const _flat = StoreAddress(id: 'a3', title: 'Flat', fullAddress: '1 Main St');

class _FakeApi extends ApiClient {
  _FakeApi({List<StoreAddress>? addresses, this.fail = false, this.gate})
    : addresses = addresses ?? <StoreAddress>[_home, _office, _flat],
      super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final List<StoreAddress> addresses;
  final bool fail;
  final Completer<void>? gate;
  final List<String> defaults = <String>[];

  @override
  Future<List<StoreAddress>> listStoreAddresses() async {
    final wait = gate;
    if (wait != null) await wait.future;
    if (fail) throw const ApiException('addresses down', statusCode: 500);
    return List<StoreAddress>.of(addresses);
  }

  @override
  Future<List<StoreAddress>> setDefaultStoreAddress(String id) async {
    defaults.add(id);
    return List<StoreAddress>.of(addresses);
  }
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  bool pick = false,
  String? selectedId,
  void Function(RouteSettings)? onRoute,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: AddressScreen(
        apiClient: api,
        pick: pick,
        selectedId: selectedId,
        mapBuilder: (context, center, onChanged) => const SizedBox(key: ValueKey('fake-map')),
      ),
      onGenerateRoute: (settings) {
        onRoute?.call(settings);
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => Scaffold(body: Text('route ${settings.name}')),
        );
      },
    ),
  );
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

AddressView _view(WidgetTester tester) =>
    tester.widget<AddressView>(find.byType(AddressView));

void main() {
  testWidgets('shows no Figma sample address while loading', (tester) async {
    final gate = Completer<void>();
    await _pump(tester, _FakeApi(gate: gate));
    await tester.pump();
    expect(_view(tester).address, isEmpty);
    expect(find.text('Home'), findsNothing);
    expect(find.text('2438 6th Ave, Ketchikan, Alaska 99901, USA'), findsNothing);
    gate.complete();
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);
  });

  testWidgets('shows the default address on top and the others below', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    final view = _view(tester);
    expect(view.homeText, 'Home');
    expect(view.v925SChugachText, '925 S Chugach St');
    expect(view.address!.map((a) => a.discount), ['Office', 'Flat']);
    expect(view.address!.first.subtitle, '2438 6th Ave');
    expect(view.selectedAddress, -1);
  });

  testWidgets('choosing a card moves the radio, the first card takes it back', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    _view(tester).onAddressTap!(1);
    await tester.pump();
    expect(_view(tester).selectedAddress, 1);
    _view(tester).onAddressAction!(0, 'radio');
    await tester.pump();
    expect(_view(tester).selectedAddress, 0);
    _view(tester).onRadio!();
    await tester.pump();
    expect(_view(tester).selectedAddress, -1);
  });

  testWidgets('starts on the address it is given', (tester) async {
    await _pump(tester, _FakeApi(), selectedId: 'a3');
    await tester.pumpAndSettle();
    expect(_view(tester).selectedAddress, 1);
  });

  testWidgets('Apply makes the chosen address the default and goes back', (tester) async {
    final api = _FakeApi();
    final routes = <String?>[];
    await _pump(tester, api, onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    _view(tester).onAddressTap!(0);
    await tester.pump();
    _view(tester).onApply!();
    await tester.pump();
    await tester.pump();
    expect(api.defaults, ['a2']);
    expect(find.text('Default address updated'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('Apply on the default address changes nothing on the server', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.pumpAndSettle();
    _view(tester).onApply!();
    await tester.pump();
    await tester.pump();
    expect(api.defaults, isEmpty);
    await _drain(tester);
  });

  testWidgets('in pick mode Apply returns the chosen address', (tester) async {
    final api = _FakeApi();
    StoreAddress? got;
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () async {
              got = await Navigator.of(context).push<StoreAddress>(
                MaterialPageRoute<StoreAddress>(
                  builder: (_) => AddressScreen(apiClient: api, pick: true),
                ),
              );
            },
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    _view(tester).onAddressTap!(1);
    await tester.pump();
    _view(tester).onApply!();
    await tester.pumpAndSettle();
    expect(got?.id, 'a3');
    expect(api.defaults, isEmpty);
  });

  testWidgets('with no saved address it says so and Apply asks to add one', (tester) async {
    await _pump(tester, _FakeApi(addresses: const <StoreAddress>[]));
    await tester.pumpAndSettle();
    expect(_view(tester).homeText, 'No saved address');
    _view(tester).onApply!();
    await tester.pump();
    await tester.pump();
    expect(find.text('Add an address first'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('a load error shows a toast', (tester) async {
    await _pump(tester, _FakeApi(fail: true));
    await tester.pump();
    await tester.pump();
    expect(find.text('addresses down'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('Add New Address opens the New Address screen', (tester) async {
    await _pump(tester, _FakeApi());
    await tester.pumpAndSettle();
    _view(tester).onAddNewAddress!();
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('fake-map')), findsOneWidget);
    expect(find.text('New Address'), findsWidgets);
  });

  testWidgets('the back arrow goes back to the previous screen', (tester) async {
    final api = _FakeApi();
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => Navigator.of(context).push<void>(
              MaterialPageRoute<void>(builder: (_) => AddressScreen(apiClient: api)),
            ),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byType(AddressView), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.byType(AddressView), findsNothing);
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('the bell opens Notifications', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.pumpAndSettle();
    _view(tester).onBell!();
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.notifications);
  });
}
