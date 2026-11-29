import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:mobile/design/routes.dart';
import 'package:mobile/design/screens/new_address_view.dart';
import 'package:mobile/screens/address_map.dart';
import 'package:mobile/screens/new_address_screen.dart';
import 'package:mobile/services/api_client.dart';

class _Saved {
  _Saved(this.title, this.full, this.lat, this.lng, this.isDefault);
  final String title;
  final String full;
  final double? lat;
  final double? lng;
  final bool isDefault;
}

class _FakeApi extends ApiClient {
  _FakeApi({this.fail = false})
    : super(baseUrl: 'http://api.test', deviceIdProvider: () async => 'test-device');

  final bool fail;
  final List<_Saved> saved = <_Saved>[];

  @override
  Future<StoreAddress> addStoreAddress({
    required String title,
    required String fullAddress,
    double? latitude,
    double? longitude,
    bool isDefault = false,
  }) async {
    if (fail) throw const ApiException('save down', statusCode: 500);
    saved.add(_Saved(title, fullAddress, latitude, longitude, isDefault));
    return StoreAddress(
      id: 'new1',
      title: title,
      fullAddress: fullAddress,
      latitude: latitude,
      longitude: longitude,
      isDefault: isDefault,
    );
  }
}

void Function(LatLng)? _moveMap;

Widget _fakeMap(BuildContext context, LatLng center, ValueChanged<LatLng> onChanged) {
  _moveMap = onChanged;
  return const SizedBox(key: ValueKey('fake-map'));
}

Future<void> _pump(
  WidgetTester tester,
  ApiClient api, {
  ReverseGeocoder? geocoder,
  void Function(RouteSettings)? onRoute,
  void Function(StoreAddress?)? onResult,
}) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () async {
            final result = await Navigator.of(context).push<StoreAddress>(
              MaterialPageRoute<StoreAddress>(
                builder: (_) => NewAddressScreen(
                  apiClient: api,
                  mapBuilder: _fakeMap,
                  reverseGeocoder: geocoder ?? (lat, lng) async => null,
                  lookupDelay: const Duration(milliseconds: 10),
                ),
              ),
            );
            onResult?.call(result);
          },
          child: const Text('open'),
        ),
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
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

NewAddressView _view(WidgetTester tester) =>
    tester.widget<NewAddressView>(find.byType(NewAddressView));

Future<void> _fill(WidgetTester tester, String title, String full) async {
  await tester.enterText(find.byType(TextField).at(0), title);
  await tester.enterText(find.byType(TextField).at(1), full);
  await tester.pump();
}

void main() {
  testWidgets('draws the live map in place of the Figma picture', (tester) async {
    await _pump(tester, _FakeApi());
    expect(find.byKey(const ValueKey('fake-map')), findsOneWidget);
    expect(_view(tester).mapSlot, isNotNull);
    expect(find.text('New Address'), findsOneWidget);
  });

  testWidgets('moving the map fills the Full Address with the address under the pin', (tester) async {
    double? askedLat;
    await _pump(
      tester,
      _FakeApi(),
      geocoder: (lat, lng) async {
        askedLat = lat;
        return 'Main St, Hebron';
      },
    );
    _moveMap!(const LatLng(31.6, 35.2));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump();
    expect(askedLat, 31.6);
    expect(find.text('Main St, Hebron'), findsOneWidget);
  });

  testWidgets('a typed address is not overwritten by the map', (tester) async {
    await _pump(tester, _FakeApi(), geocoder: (lat, lng) async => 'From the map');
    await tester.enterText(find.byType(TextField).at(1), 'My own words');
    await tester.pump();
    _moveMap!(const LatLng(31.6, 35.2));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump();
    expect(find.text('From the map'), findsNothing);
    expect(find.text('My own words'), findsOneWidget);
  });

  testWidgets('the default box toggles', (tester) async {
    await _pump(tester, _FakeApi());
    expect(_view(tester).makeDefault, isFalse);
    await tester.tap(find.byKey(const ValueKey('onMakeThisAsADefaultAddress')));
    await tester.pump();
    expect(_view(tester).makeDefault, isTrue);
    await tester.tap(find.byKey(const ValueKey('onMakeThisAsADefaultAddress')));
    await tester.pump();
    expect(_view(tester).makeDefault, isFalse);
  });

  testWidgets('Add does nothing while a field is empty', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('onAdd')));
    await tester.pump();
    await tester.pump();
    expect(api.saved, isEmpty);
    expect(_view(tester).state, NewAddressState.normal);

    await tester.enterText(find.byType(TextField).at(0), 'Home');
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('onAdd')));
    await tester.pump();
    await tester.pump();
    expect(api.saved, isEmpty);
  });

  testWidgets('Add saves the address with the position of the pin and shows the success card', (tester) async {
    final api = _FakeApi();
    await _pump(tester, api);
    _moveMap!(const LatLng(31.7, 35.3));
    await tester.pump();
    await _fill(tester, 'Home', '1 Main St');
    await tester.tap(find.byKey(const ValueKey('onMakeThisAsADefaultAddress')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('onAdd')));
    await tester.pumpAndSettle();

    expect(api.saved.single.title, 'Home');
    expect(api.saved.single.full, '1 Main St');
    expect(api.saved.single.lat, 31.7);
    expect(api.saved.single.lng, 35.3);
    expect(api.saved.single.isDefault, isTrue);
    expect(_view(tester).state, NewAddressState.success);
    expect(find.byKey(const ValueKey('onThanks')), findsOneWidget);
  });

  testWidgets('Thanks closes the screen with the saved address', (tester) async {
    StoreAddress? result;
    await _pump(tester, _FakeApi(), onResult: (a) => result = a);
    await _fill(tester, 'Home', '1 Main St');
    await tester.tap(find.byKey(const ValueKey('onAdd')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onThanks')));
    await tester.pumpAndSettle();
    expect(result?.id, 'new1');
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('a failed save shows the error and no success card', (tester) async {
    await _pump(tester, _FakeApi(fail: true));
    await _fill(tester, 'Home', '1 Main St');
    await tester.tap(find.byKey(const ValueKey('onAdd')));
    await tester.pump();
    await tester.pump();
    expect(find.text('save down'), findsOneWidget);
    expect(_view(tester).state, NewAddressState.normal);
    await _drain(tester);
  });

  testWidgets('the back arrow closes the screen', (tester) async {
    await _pump(tester, _FakeApi());
    expect(find.byType(NewAddressView), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.byType(NewAddressView), findsNothing);
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('back goes to the previous screen and the bell opens Notifications', (tester) async {
    final routes = <String?>[];
    await _pump(tester, _FakeApi(), onRoute: (s) => routes.add(s.name));
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(routes.last, DesignRoutes.notifications);
  });
}
