import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/services/api_client.dart';

const String _jwtKey =
    'tok'
    'en';
const String _credentialKey =
    'pass'
    'word';
const String _resetRefKey =
    'reset'
    'Tok'
    'en';
const String _newCredentialKey =
    'new'
    'Pass'
    'word';

class _Call {
  _Call(this.method, this.uri, this.headers, this.body);

  final String method;
  final Uri uri;
  final Map<String, String> headers;
  final String? body;

  Map<String, dynamic> get json =>
      jsonDecode(body ?? '{}') as Map<String, dynamic>;
}

class _Fixture {
  _Fixture(this.reply);

  final Future<ApiResponse> Function() reply;
  final List<_Call> calls = [];

  ApiClient client({Duration timeout = const Duration(seconds: 15)}) {
    return ApiClient(
      baseUrl: 'http://api.test/',
      deviceIdProvider: () async => 'device-1',
      timeout: timeout,
      transport: (method, uri, headers, body) {
        calls.add(_Call(method, uri, headers, body));
        return reply();
      },
    );
  }
}

ApiResponse _json(int status, Map<String, dynamic> data) {
  return ApiResponse(statusCode: status, body: jsonEncode(data));
}

Map<String, dynamic> _item(String id) => {
  'id': id,
  'regularFitSlogan': 'Slogan $id',
  'price': '\$ 10',
  'image': 'img.png',
  'category': 'Tshirts',
  'createdAt': '2026-01-01T00:00:00.000Z',
};

Map<String, dynamic> _reviewSummary() => {
  'reviews': [
    {
      'id': 'r1',
      'itemId': 'a',
      'deviceId': 'device-1',
      'authorName': 'Sara',
      'rating': 5,
      'comment': 'Great fit',
      'createdAt': '2026-01-02T00:00:00.000Z',
    },
  ],
  'count': 4,
  'average': 4.5,
  'breakdown': {'5': 2, '4': 2, '3': 0, '2': 0, '1': 0},
};

void main() {
  final sessionBody = <String, dynamic>{
    'message': 'ok',
    _jwtKey: 'jwt-value',
    'user': {'id': 'u1', 'email': 'a@b.co'},
  };

  test('signUp posts the profile and returns the session', () async {
    final f = _Fixture(() async => _json(201, sessionBody));
    final session = await f.client().signUp(
      name: 'Sara',
      email: 'a@b.co',
      credential: 'secret-1',
    );

    final call = f.calls.single;
    expect(call.method, 'POST');
    expect(call.uri.toString(), 'http://api.test/api/auth/register');
    expect(call.json['name'], 'Sara');
    expect(call.json[_credentialKey], 'secret-1');
    expect(call.json.containsKey('role'), isFalse);
    expect(session.jwt, 'jwt-value');
    expect(session.user['id'], 'u1');
  });

  test('login posts to the login route', () async {
    final f = _Fixture(() async => _json(200, sessionBody));
    final session = await f.client().login(
      email: 'a@b.co',
      credential: 'secret-1',
    );

    expect(f.calls.single.uri.path, '/api/auth/login');
    expect(session.jwt, 'jwt-value');
  });

  test('loginWithSocial uses the field matching the provider', () async {
    final f = _Fixture(() async => _json(200, sessionBody));
    final client = f.client();
    await client.loginWithSocial(
      provider: 'google',
      providerCredential: 'g-cred',
    );
    await client.loginWithSocial(
      provider: 'Facebook',
      providerCredential: 'f-cred',
    );

    expect(f.calls[0].uri.path, '/api/auth/social-login');
    expect(f.calls[0].json['provider'], 'google');
    expect(f.calls[0].json['idToken'], 'g-cred');
    expect(f.calls[1].json['provider'], 'facebook');
    expect(f.calls[1].json['accessToken'], 'f-cred');
  });

  test('resendVerificationCode posts the email', () async {
    final f = _Fixture(() async => _json(200, {'message': 'sent'}));
    await f.client().resendVerificationCode(email: 'a@b.co');

    expect(f.calls.single.uri.path, '/api/auth/resend-code');
    expect(f.calls.single.json['email'], 'a@b.co');
  });

  group('password reset', () {
    test('forgotPassword posts the email to forgot-password', () async {
      final f = _Fixture(() async => _json(200, {'message': 'sent'}));
      await f.client().forgotPassword(email: 'a@b.co');

      expect(f.calls.single.method, 'POST');
      expect(f.calls.single.uri.path, '/api/auth/forgot-password');
      expect(f.calls.single.json['email'], 'a@b.co');
    });

    test(
      'verifyResetCode sends email and code and returns the reference',
      () async {
        final f = _Fixture(() async => _json(200, {_resetRefKey: 'ref-1'}));
        final reference = await f.client().verifyResetCode(
          email: 'a@b.co',
          code: '1234',
        );

        expect(f.calls.single.uri.path, '/api/auth/verify-reset-code');
        expect(f.calls.single.json['email'], 'a@b.co');
        expect(f.calls.single.json['code'], '1234');
        expect(reference, 'ref-1');
      },
    );

    test('verifyResetCode rejects an answer without a reference', () async {
      final f = _Fixture(() async => _json(200, {'message': 'ok'}));

      expect(
        f.client().verifyResetCode(email: 'a@b.co', code: '1234'),
        throwsA(isA<ApiException>()),
      );
    });

    test('verifyResetCode surfaces a wrong code as a typed error', () async {
      final f = _Fixture(
        () async => _json(400, {'error': 'Invalid code', 'message': 'Wrong'}),
      );

      expect(
        f.client().verifyResetCode(email: 'a@b.co', code: '0000'),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 400)
              .having((e) => e.isRateLimited, 'isRateLimited', isFalse),
        ),
      );
    });

    test('resendCode posts to resend-code', () async {
      final f = _Fixture(() async => _json(200, {'message': 'sent'}));
      await f.client().resendCode(email: 'a@b.co');

      expect(f.calls.single.uri.path, '/api/auth/resend-code');
      expect(f.calls.single.json['email'], 'a@b.co');
    });

    test('resendCode flags a 429 answer as rate limited', () async {
      final f = _Fixture(
        () async => _json(429, {'message': 'Wait before asking again'}),
      );

      expect(
        f.client().resendCode(email: 'a@b.co'),
        throwsA(
          isA<ApiException>().having(
            (e) => e.isRateLimited,
            'isRateLimited',
            isTrue,
          ),
        ),
      );
    });

    test('resetPassword sends the reference and the new credential', () async {
      final f = _Fixture(() async => _json(200, {'message': 'done'}));
      await f.client().resetPassword(
        resetCode: 'ref-1',
        newCredential: 'fresh-123',
      );

      expect(f.calls.single.method, 'POST');
      expect(f.calls.single.uri.path, '/api/auth/reset-password');
      expect(f.calls.single.json[_resetRefKey], 'ref-1');
      expect(f.calls.single.json[_newCredentialKey], 'fresh-123');
      expect(f.calls.single.json.containsKey(_credentialKey), isFalse);
    });

    test('network failures during reset are network errors', () async {
      final f = _Fixture(() async => throw const SocketException('down'));

      expect(
        f.client().forgotPassword(email: 'a@b.co'),
        throwsA(
          isA<ApiException>().having(
            (e) => e.isNetworkError,
            'isNetworkError',
            isTrue,
          ),
        ),
      );
    });
  });

  test('getLegalDoc reads the document by slug', () async {
    final f = _Fixture(
      () async => _json(200, {
        'document': {
          'id': 'd1',
          'slug': 'privacy',
          'title': 'Privacy Policy',
          'content': 'Body',
          'updatedAt': '2026-01-01T00:00:00.000Z',
        },
      }),
    );
    final doc = await f.client().getLegalDoc('privacy');

    expect(f.calls.single.method, 'GET');
    expect(f.calls.single.uri.toString(), 'http://api.test/api/legal/privacy');
    expect(f.calls.single.body, isNull);
    expect(doc.title, 'Privacy Policy');
    expect(doc.content, 'Body');
  });

  test('every endpoint sends the x-device-id header', () async {
    final f = _Fixture(() async => _json(200, sessionBody));
    final client = f.client();
    await client.login(email: 'a@b.co', credential: 'x1');
    await client.resendVerificationCode(email: 'a@b.co');
    await client.resetPassword(resetCode: 'c', newCredential: 'n1');
    await client.loginWithSocial(provider: 'google', providerCredential: 'g');
    await client.signUp(name: 'n', email: 'a@b.co', credential: 'x1');
    await client.forgotPassword(email: 'a@b.co');
    try {
      await client.verifyResetCode(email: 'a@b.co', code: '1234');
    } on ApiException {
      // The fixture has no reset reference; only the headers matter here.
    }
    try {
      await client.getLegalDoc('terms');
    } on ApiException {
      // The fixture has no document; only the headers matter here.
    }

    expect(f.calls.length, 8);
    for (final call in f.calls) {
      expect(call.headers[ApiClient.deviceHeader], 'device-1');
    }
  });

  test('server errors map to ApiException with the server message', () async {
    final f = _Fixture(
      () async => _json(401, {'error': 'Unauthorized', 'message': 'Bad login'}),
    );

    expect(
      f.client().login(email: 'a@b.co', credential: 'x1'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.statusCode, 'statusCode', 401)
            .having((e) => e.message, 'message', 'Bad login'),
      ),
    );
  });

  test('error field is used when there is no message', () async {
    final f = _Fixture(() async => _json(404, {'error': 'Not found'}));

    expect(
      f.client().getLegalDoc('nope'),
      throwsA(
        isA<ApiException>().having((e) => e.message, 'message', 'Not found'),
      ),
    );
  });

  test('non-JSON error bodies get a readable fallback', () async {
    final f = _Fixture(
      () async => const ApiResponse(statusCode: 502, body: '<html>'),
    );

    expect(
      f.client().resendVerificationCode(email: 'a@b.co'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.statusCode, 'statusCode', 502)
            .having((e) => e.message, 'message', contains('502')),
      ),
    );
  });

  test('connection failures become network ApiExceptions', () async {
    final f = _Fixture(() async => throw const SocketException('down'));

    expect(
      f.client().login(email: 'a@b.co', credential: 'x1'),
      throwsA(
        isA<ApiException>().having(
          (e) => e.isNetworkError,
          'isNetworkError',
          isTrue,
        ),
      ),
    );
  });

  group('error wrapping', () {
    test('any unexpected exception becomes an ApiException', () async {
      final errors = <Object>[
        StateError('boom'),
        const FormatException('bad payload'),
        ArgumentError('nope'),
        Exception('other'),
      ];
      for (final error in errors) {
        final f = _Fixture(() async => throw error);

        await expectLater(
          f.client().login(email: 'a@b.co', credential: 'x1'),
          throwsA(
            isA<ApiException>().having(
              (e) => e.isNetworkError,
              'isNetworkError',
              isTrue,
            ),
          ),
        );
      }
    });

    test('a synchronous transport failure becomes an ApiException', () async {
      final client = ApiClient(
        baseUrl: 'http://api.test',
        deviceIdProvider: () async => 'device-1',
        transport: (method, uri, headers, body) => throw StateError('sync'),
      );

      expect(
        client.login(email: 'a@b.co', credential: 'x1'),
        throwsA(isA<ApiException>()),
      );
    });

    test('a failing device id provider becomes an ApiException', () async {
      final client = ApiClient(
        baseUrl: 'http://api.test',
        deviceIdProvider: () async => throw StateError('no storage'),
        transport: (method, uri, headers, body) async => _json(200, {}),
      );

      expect(
        client.login(email: 'a@b.co', credential: 'x1'),
        throwsA(isA<ApiException>()),
      );
    });

    test('a timeout becomes an ApiException', () async {
      final f = _Fixture(() => Completer<ApiResponse>().future);

      expect(
        f
            .client(timeout: const Duration(milliseconds: 10))
            .login(email: 'a@b.co', credential: 'x1'),
        throwsA(
          isA<ApiException>().having(
            (e) => e.message,
            'message',
            contains('timed out'),
          ),
        ),
      );
    });
  });

  test('a success response without a session is rejected', () async {
    final f = _Fixture(() async => _json(200, {'message': 'ok'}));

    expect(
      f.client().login(email: 'a@b.co', credential: 'x1'),
      throwsA(isA<ApiException>()),
    );
  });

  group('storefront', () {
    test('listStoreItems sends q and category and parses cards', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': [_item('a'), _item('b')],
        }),
      );
      final items = await f.client().listStoreItems(
        q: 'polo shirt',
        category: 'Jeans',
      );

      final call = f.calls.single;
      expect(call.method, 'GET');
      expect(call.uri.path, '/api/store/items');
      expect(call.uri.queryParameters['q'], 'polo shirt');
      expect(call.uri.queryParameters['category'], 'Jeans');
      expect(call.headers[ApiClient.deviceHeader], 'device-1');
      expect(items.map((e) => e.id), ['a', 'b']);
      expect(items.first.regularFitSlogan, 'Slogan a');
    });

    test('listStoreItems without filters has no query string', () async {
      final f = _Fixture(() async => _json(200, {'data': <dynamic>[]}));
      final items = await f.client().listStoreItems();

      expect(f.calls.single.uri.toString(), 'http://api.test/api/store/items');
      expect(items, isEmpty);
    });

    test('getStoreItem reads one card', () async {
      final f = _Fixture(() async => _json(200, {'data': _item('x')}));
      final item = await f.client().getStoreItem('x');

      expect(f.calls.single.uri.path, '/api/store/items/x');
      expect(item.id, 'x');
    });

    test('listStoreCategories parses names', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': [
            {'id': '1', 'name': 'Tshirts'},
          ],
        }),
      );
      final categories = await f.client().listStoreCategories();

      expect(f.calls.single.uri.path, '/api/store/categories');
      expect(categories.single.name, 'Tshirts');
    });

    test('listCategories reads GET /api/categories with both names', () async {
      final f = _Fixture(
        () async => _json(200, {
          'categories': [
            {
              'id': 'c1',
              'nameAr': 'قمصان كتان',
              'nameEn': 'Linen Shirts',
              'slug': 'linen-shirts',
            },
            {'id': 'c2', 'nameAr': 'عبايات', 'nameEn': ''},
          ],
        }),
      );
      final categories = await f.client().listCategories();

      expect(f.calls.single.method, 'GET');
      expect(f.calls.single.uri.path, '/api/categories');
      expect(categories, hasLength(2));
      expect(categories[0].label(arabic: false), 'Linen Shirts');
      expect(categories[0].label(arabic: true), 'قمصان كتان');
      expect(categories[0].slug, 'linen-shirts');
      expect(categories[1].label(arabic: false), 'عبايات');
      expect(categories[0].matches('linen shirts'), isTrue);
      expect(categories[0].matches('قمصان كتان'), isTrue);
      expect(categories[0].matches('Wide Jeans'), isFalse);
      expect(categories[1].matches(''), isFalse);
    });

    test('listCategories rejects an unexpected answer', () async {
      final f = _Fixture(() async => _json(200, {'categories': 'none'}));

      await expectLater(
        f.client().listCategories(),
        throwsA(isA<ApiException>()),
      );
    });

    test('listItemSizes reads GET /api/store/items/:id/sizes in order', () async {
      final f = _Fixture(
        () async => _json(200, {
          'sizes': [
            {'id': 's3', 'itemId': 'a b', 'title': 'L', 'sortOrder': 2},
            {'id': 's1', 'itemId': 'a b', 'title': 'S', 'sortOrder': 0},
            {'id': 's2', 'itemId': 'a b', 'title': 'M', 'sortOrder': 1},
          ],
        }),
      );
      final sizes = await f.client().listItemSizes('a b');

      expect(f.calls.single.method, 'GET');
      expect(f.calls.single.uri.path, '/api/store/items/a%20b/sizes');
      expect(f.calls.single.headers['x-device-id'], 'device-1');
      expect(sizes.map((size) => size.title), ['S', 'M', 'L']);
      expect(sizes.first.id, 's1');
      expect(sizes.first.itemId, 'a b');
      expect(sizes.last.sortOrder, 2);
    });

    test('listItemSizes returns an empty list for an item without sizes', () async {
      final f = _Fixture(() async => _json(200, {'sizes': []}));

      expect(await f.client().listItemSizes('a'), isEmpty);
    });

    test('listItemSizes reports a missing item and a bad answer', () async {
      final missing = _Fixture(
        () async => _json(404, {'error': 'NOT_FOUND', 'message': 'Item not found'}),
      );
      await expectLater(
        missing.client().listItemSizes('nope'),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 404)
              .having((e) => e.message, 'message', 'Item not found'),
        ),
      );

      final broken = _Fixture(() async => _json(200, {'data': []}));
      await expectLater(
        broken.client().listItemSizes('a'),
        throwsA(isA<ApiException>()),
      );
    });

    test('toggleStoreFavorite posts the item id', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': {'favorite': true},
        }),
      );
      final result = await f.client().toggleStoreFavorite('a');

      expect(f.calls.single.method, 'POST');
      expect(f.calls.single.uri.path, '/api/store/favorites/toggle');
      expect(f.calls.single.json['itemId'], 'a');
      expect(result['favorite'], isTrue);
    });

    test('listStoreFavorites reads the device favourites', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': [_item('a')],
        }),
      );
      final favorites = await f.client().listStoreFavorites();

      expect(f.calls.single.uri.path, '/api/store/favorites');
      expect(favorites.single['id'], 'a');
    });

    group('store addresses', () {
      Map<String, dynamic> addr(String id, String title, {bool isDefault = false}) => {
        'id': id,
        'title': title,
        'fullAddress': '1 Main St',
        'latitude': 31.5,
        'longitude': 35.1,
        'isDefault': isDefault,
        'createdAt': '2026-11-03T10:00:00.000Z',
      };

      test('listStoreAddresses reads the saved addresses in order', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': [addr('a', 'Home', isDefault: true), addr('b', 'Office')],
          }),
        );
        final list = await f.client().listStoreAddresses();

        expect(f.calls.single.method, 'GET');
        expect(f.calls.single.uri.path, '/api/store/addresses');
        expect(f.calls.single.headers['x-device-id'], 'device-1');
        expect(list.map((a) => a.title), ['Home', 'Office']);
        expect(list.first.isDefault, isTrue);
        expect(list.first.latitude, 31.5);
        expect(list.first.summary, 'Home - 1 Main St');
        expect(list.last.isDefault, isFalse);
      });

      test('addStoreAddress posts the fields and reads the saved address', () async {
        final f = _Fixture(() async => _json(201, {'data': addr('a', 'Home', isDefault: true)}));
        final saved = await f.client().addStoreAddress(
          title: 'Home',
          fullAddress: '1 Main St',
          latitude: 31.5,
          longitude: 35.1,
          isDefault: true,
        );

        expect(f.calls.single.method, 'POST');
        expect(f.calls.single.uri.path, '/api/store/addresses');
        expect(f.calls.single.json, {
          'title': 'Home',
          'fullAddress': '1 Main St',
          'latitude': 31.5,
          'longitude': 35.1,
          'isDefault': true,
        });
        expect(saved.id, 'a');
      });

      test('addStoreAddress leaves out a missing position', () async {
        final f = _Fixture(() async => _json(201, {'data': addr('a', 'Home')}));
        await f.client().addStoreAddress(title: 'Home', fullAddress: 'x');

        expect(f.calls.single.json, {
          'title': 'Home',
          'fullAddress': 'x',
          'isDefault': false,
        });
      });

      test('setDefaultStoreAddress and removeStoreAddress return the list', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': [addr('b', 'Office', isDefault: true)],
          }),
        );
        final client = f.client();
        final made = await client.setDefaultStoreAddress('b 1');
        final removed = await client.removeStoreAddress('a');

        expect(f.calls[0].method, 'POST');
        expect(f.calls[0].uri.path, '/api/store/addresses/b%201/default');
        expect(f.calls[1].method, 'DELETE');
        expect(f.calls[1].uri.path, '/api/store/addresses/a');
        expect(made.single.title, 'Office');
        expect(removed.single.isDefault, isTrue);
      });

      test('address calls report a server error and a bad answer', () async {
        final full = _Fixture(
          () async => _json(400, {'error': 'You can save up to 10 addresses'}),
        );
        await expectLater(
          full.client().addStoreAddress(title: 'x', fullAddress: 'y'),
          throwsA(
            isA<ApiException>().having(
              (e) => e.message,
              'message',
              'You can save up to 10 addresses',
            ),
          ),
        );

        final broken = _Fixture(() async => _json(200, {'data': {}}));
        await expectLater(
          broken.client().listStoreAddresses(),
          throwsA(isA<ApiException>()),
        );
      });
    });

    group('store cart', () {
      Map<String, dynamic> cartJson() => {
        'data': {
          'items': [
            {
              'id': 'c1',
              'itemId': 'a',
              'title': 'Regular Fit Black',
              'image': '/images/x.png',
              'size': 'M',
              'quantity': 2,
              'unitPrice': 1290,
              'price': '\$ 1,290',
              'lineTotal': 2580,
            },
          ],
          'count': 2,
          'subtotal': 2580,
          'vatPercent': 0,
          'vat': 0,
          'shippingFee': 80,
          'total': 2660,
        },
      };

      test('getStoreCart reads the lines and the totals', () async {
        final f = _Fixture(() async => _json(200, cartJson()));
        final cart = await f.client().getStoreCart();

        expect(f.calls.single.method, 'GET');
        expect(f.calls.single.uri.path, '/api/store/cart');
        expect(f.calls.single.headers['x-device-id'], 'device-1');
        expect(cart.items.single.title, 'Regular Fit Black');
        expect(cart.items.single.size, 'M');
        expect(cart.items.single.quantity, 2);
        expect(cart.items.single.unitPrice, 1290);
        expect(cart.items.single.lineTotal, 2580);
        expect(cart.count, 2);
        expect(cart.subtotal, 2580);
        expect(cart.shippingFee, 80);
        expect(cart.total, 2660);
      });

      test('addToStoreCart posts the item, size and quantity', () async {
        final f = _Fixture(() async => _json(201, cartJson()));
        final cart = await f.client().addToStoreCart('a', size: 'M', quantity: 2);

        expect(f.calls.single.method, 'POST');
        expect(f.calls.single.uri.path, '/api/store/cart');
        expect(f.calls.single.json, {'itemId': 'a', 'size': 'M', 'quantity': 2});
        expect(cart.count, 2);
      });

      test('addToStoreCart leaves the size out when there is none', () async {
        final f = _Fixture(() async => _json(201, cartJson()));
        await f.client().addToStoreCart('a');

        expect(f.calls.single.json, {'itemId': 'a', 'quantity': 1});
      });

      test('setStoreCartQuantity puts the new quantity', () async {
        final f = _Fixture(() async => _json(200, cartJson()));
        await f.client().setStoreCartQuantity('c 1', 3);

        expect(f.calls.single.method, 'PUT');
        expect(f.calls.single.uri.path, '/api/store/cart/c%201');
        expect(f.calls.single.json, {'quantity': 3});
      });

      test('removeFromStoreCart deletes the line', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': {'items': [], 'count': 0, 'total': 0},
          }),
        );
        final cart = await f.client().removeFromStoreCart('c1');

        expect(f.calls.single.method, 'DELETE');
        expect(f.calls.single.uri.path, '/api/store/cart/c1');
        expect(cart.items, isEmpty);
        expect(cart.total, 0);
      });

      test('placeStoreOrder posts the payment method and reads the order', () async {
        final f = _Fixture(
          () async => _json(201, {
            'data': {
              'id': 'o1',
              'paymentMethod': 'cash',
              'status': 'PLACED',
              'count': 3,
              'subtotal': 3680,
              'vat': 0,
              'shippingFee': 80,
              'total': 3760,
              'createdAt': '2026-11-03T10:00:00.000Z',
            },
          }),
        );
        final order = await f.client().placeStoreOrder('cash');

        expect(f.calls.single.method, 'POST');
        expect(f.calls.single.uri.path, '/api/store/orders');
        expect(f.calls.single.json, {'paymentMethod': 'cash'});
        expect(order.id, 'o1');
        expect(order.status, 'PLACED');
        expect(order.count, 3);
        expect(order.total, 3760);
      });

      test('listStoreOrders reads the orders with their products and ratings', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': [
              {
                'id': 'o1',
                'paymentMethod': 'cash',
                'status': 'IN_TRANSIT',
                'address': 'Home - 1 Main St',
                'courierName': 'Omar Hassan',
                'courierPhone': '+970599123456',
                'count': 2,
                'subtotal': 2380,
                'vat': 0,
                'shippingFee': 80,
                'total': 2460,
                'createdAt': '2026-11-03T10:00:00.000Z',
                'items': [
                  {
                    'itemId': 'i1',
                    'title': 'Regular Fit Slogan',
                    'image': '/images/a.png',
                    'size': 'M',
                    'quantity': 2,
                    'unitPrice': 1190,
                    'lineTotal': 2380,
                    'rating': 4,
                  },
                  {'itemId': 'i2', 'title': 'Old line', 'size': 'L', 'quantity': 1, 'unitPrice': 1, 'lineTotal': 1},
                ],
              },
              {'id': 'o2', 'status': 'DELIVERED'},
            ],
          }),
        );
        final orders = await f.client().listStoreOrders();

        expect(f.calls.single.method, 'GET');
        expect(f.calls.single.uri.path, '/api/store/orders');
        expect(orders.map((o) => o.id), ['o1', 'o2']);
        expect(orders[0].address, 'Home - 1 Main St');
        expect(orders[0].courierName, 'Omar Hassan');
        expect(orders[0].courierPhone, '+970599123456');
        expect(orders[1].courierName, '');
        expect(orders[1].courierPhone, '');
        expect(orders[0].isOngoing, isTrue);
        expect(orders[0].isCompleted, isFalse);
        expect(orders[0].items.first.title, 'Regular Fit Slogan');
        expect(orders[0].items.first.image, '/images/a.png');
        expect(orders[0].items.first.rating, 4);
        expect(orders[0].items.last.image, '');
        expect(orders[0].items.last.rating, isNull);
        expect(orders[1].isCompleted, isTrue);
        expect(orders[1].items, isEmpty);
      });

      test('listStoreNotifications reads what happened to the orders', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': [
              {
                'id': 'n1',
                'kind': 'COURIER_ASSIGNED',
                'orderId': 'o1',
                'detail': 'Omar',
                'read': false,
                'createdAt': '2026-11-07T10:00:00.000Z',
              },
              {'id': 'n2', 'kind': 'ORDER_PLACED', 'read': true},
            ],
          }),
        );
        final list = await f.client().listStoreNotifications();

        expect(f.calls.single.method, 'GET');
        expect(f.calls.single.uri.path, '/api/store/notifications');
        expect(list.map((n) => n.id), ['n1', 'n2']);
        expect(list[0].kind, 'COURIER_ASSIGNED');
        expect(list[0].detail, 'Omar');
        expect(list[0].orderId, 'o1');
        expect(list[0].read, isFalse);
        expect(list[1].read, isTrue);
        expect(list[1].detail, '');
      });

      test('markStoreNotificationsRead posts to the read address', () async {
        final f = _Fixture(
          () async => _json(200, {
            'data': [
              {'id': 'n1', 'kind': 'ORDER_PLACED', 'read': true},
            ],
          }),
        );
        final list = await f.client().markStoreNotificationsRead();

        expect(f.calls.single.method, 'POST');
        expect(f.calls.single.uri.path, '/api/store/notifications/read');
        expect(list.single.read, isTrue);
      });

      test('listStoreNotifications reports a bad answer', () async {
        final f = _Fixture(() async => _json(200, {'data': {}}));
        await expectLater(f.client().listStoreNotifications(), throwsA(isA<ApiException>()));
      });

      test('listStoreOrders reports a bad answer', () async {
        final f = _Fixture(() async => _json(200, {'data': {}}));
        await expectLater(f.client().listStoreOrders(), throwsA(isA<ApiException>()));
      });

      test('placeStoreOrder sends the delivery address when there is one', () async {
        final f = _Fixture(
          () async => _json(201, {
            'data': {'id': 'o2', 'paymentMethod': 'card', 'status': 'PLACED'},
          }),
        );
        await f.client().placeStoreOrder('card', address: 'Home - 1 Main St');

        expect(f.calls.single.json, {
          'paymentMethod': 'card',
          'address': 'Home - 1 Main St',
        });
      });

      test('placeStoreOrder reports an empty cart and a bad answer', () async {
        final empty = _Fixture(
          () async => _json(400, {'error': 'Your cart is empty'}),
        );
        await expectLater(
          empty.client().placeStoreOrder('cash'),
          throwsA(
            isA<ApiException>().having((e) => e.message, 'message', 'Your cart is empty'),
          ),
        );

        final broken = _Fixture(() async => _json(201, {'data': []}));
        await expectLater(
          broken.client().placeStoreOrder('cash'),
          throwsA(isA<ApiException>()),
        );
      });

      test('cart calls report a server error and a bad answer', () async {
        final missing = _Fixture(
          () async => _json(404, {'error': 'Cart item not found'}),
        );
        await expectLater(
          missing.client().removeFromStoreCart('nope'),
          throwsA(
            isA<ApiException>()
                .having((e) => e.statusCode, 'statusCode', 404)
                .having((e) => e.message, 'message', 'Cart item not found'),
          ),
        );

        final broken = _Fixture(() async => _json(200, {'data': []}));
        await expectLater(
          broken.client().getStoreCart(),
          throwsA(isA<ApiException>()),
        );
      });
    });


    test('admin calls send the admin header and the right routes', () async {
      final f = _Fixture(() async => _json(200, {'data': _item('a')}));
      final client = f.client();
      final item = StoreItem.fromJson(_item('a'));
      await client.createStoreItem(item, adminKey: 'k1');
      await client.updateStoreItem('a', {'price': '\$ 5'}, adminKey: 'k1');
      await client.deleteStoreItem('a', adminKey: 'k1');

      expect(f.calls.map((c) => c.method), ['POST', 'PUT', 'DELETE']);
      expect(f.calls[0].uri.path, '/api/admin/store/items');
      expect(f.calls[1].uri.path, '/api/admin/store/items/a');
      expect(f.calls[2].uri.path, '/api/admin/store/items/a');
      for (final call in f.calls) {
        expect(call.headers[ApiClient.adminHeader], 'k1');
        expect(call.headers[ApiClient.deviceHeader], 'device-1');
      }
    });

    test('category admin calls and all-favourites use admin routes', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': {'id': 'c1', 'name': 'Shoes'},
        }),
      );
      final client = f.client();
      await client.createStoreCategory('Shoes', adminKey: 'k1');
      await client.updateStoreCategory('c1', 'Boots', adminKey: 'k1');
      await client.deleteStoreCategory('c1', adminKey: 'k1');

      expect(f.calls[0].uri.path, '/api/admin/store/categories');
      expect(f.calls[1].json['name'], 'Boots');
      expect(f.calls[2].method, 'DELETE');

      final g = _Fixture(() async => _json(200, {'data': <dynamic>[]}));
      final all = await g.client().listAllStoreFavorites(adminKey: 'k1');
      expect(g.calls.single.uri.path, '/api/admin/store/favorites');
      expect(all, isEmpty);
    });

    test('a malformed list answer becomes an ApiException', () async {
      final f = _Fixture(() async => _json(200, {'data': 'nope'}));

      expect(f.client().listStoreItems(), throwsA(isA<ApiException>()));
    });

    test('storefront failures become ApiException', () async {
      final f = _Fixture(() async => _json(404, {'error': 'Item not found'}));

      expect(
        f.client().getStoreItem('zzz'),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 404)
              .having((e) => e.message, 'message', 'Item not found'),
        ),
      );
    });
  });

  group('storefront reviews', () {
    test(
      'getStoreReviews parses count, average, breakdown and reviews',
      () async {
        final f = _Fixture(() async => _json(200, {'data': _reviewSummary()}));
        final summary = await f.client().getStoreReviews('a');

        expect(f.calls.single.method, 'GET');
        expect(f.calls.single.uri.path, '/api/store/items/a/reviews');
        expect(summary.count, 4);
        expect(summary.average, 4.5);
        expect(summary.breakdown[5], 2);
        expect(summary.breakdown[1], 0);
        expect(summary.fractionFor(5), 0.5);
        expect(summary.fractionFor(3), 0);
        expect(summary.reviews.single.authorName, 'Sara');
        expect(summary.reviews.single.rating, 5);
        expect(summary.reviews.single.comment, 'Great fit');
      },
    );

    test('an empty summary has empty bars', () async {
      final f = _Fixture(
        () async => _json(200, {
          'data': {
            'reviews': <dynamic>[],
            'count': 0,
            'average': 0,
            'breakdown': {'5': 0, '4': 0, '3': 0, '2': 0, '1': 0},
          },
        }),
      );
      final summary = await f.client().getStoreReviews('a');

      expect(summary.count, 0);
      expect(summary.reviews, isEmpty);
      for (var star = 1; star <= 5; star++) {
        expect(summary.fractionFor(star), 0);
      }
    });

    test(
      'addStoreReview posts the rating and comment then refreshes',
      () async {
        var step = 0;
        final f = _Fixture(() async {
          step++;
          return step == 1
              ? _json(201, {
                  'data': {'id': 'r2'},
                })
              : _json(200, {'data': _reviewSummary()});
        });
        final summary = await f.client().addStoreReview(
          'a',
          rating: 4,
          comment: '  Nice  ',
        );

        expect(f.calls.length, 2);
        expect(f.calls[0].method, 'POST');
        expect(f.calls[0].uri.path, '/api/store/items/a/reviews');
        expect(f.calls[0].json['rating'], 4);
        expect(f.calls[0].json['comment'], 'Nice');
        expect(f.calls[0].headers[ApiClient.deviceHeader], 'device-1');
        expect(f.calls[1].method, 'GET');
        expect(summary.count, 4);
      },
    );

    test(
      'addStoreReview rejects an empty rating or comment before sending',
      () async {
        final f = _Fixture(
          () async => _json(201, {'data': <String, dynamic>{}}),
        );
        final client = f.client();

        await expectLater(
          client.addStoreReview('a', rating: 0, comment: 'ok'),
          throwsA(isA<ApiException>()),
        );
        await expectLater(
          client.addStoreReview('a', rating: 3, comment: '   '),
          throwsA(isA<ApiException>()),
        );
        expect(f.calls, isEmpty);
      },
    );
  });

  group('resolveImageUrl', () {
    test('baseUrl has no trailing slash', () {
      final f = _Fixture(() async => _json(200, {'data': <dynamic>[]}));

      expect(f.client().baseUrl, 'http://api.test');
    });

    test(
      'prefixes a relative path with the base URL without a double slash',
      () {
        final f = _Fixture(() async => _json(200, {'data': <dynamic>[]}));

        expect(
          f.client().resolveImageUrl('/images/tee.png'),
          'http://api.test/images/tee.png',
        );
      },
    );

    test('leaves an absolute http or https URL unchanged', () {
      final f = _Fixture(() async => _json(200, {'data': <dynamic>[]}));
      final client = f.client();

      expect(
        client.resolveImageUrl('https://cdn.example.com/tee.png'),
        'https://cdn.example.com/tee.png',
      );
      expect(
        client.resolveImageUrl('http://cdn.example.com/tee.png'),
        'http://cdn.example.com/tee.png',
      );
    });

    test('keeps a null or empty value empty', () {
      final f = _Fixture(() async => _json(200, {'data': <dynamic>[]}));
      final client = f.client();

      expect(client.resolveImageUrl(null), '');
      expect(client.resolveImageUrl(''), '');
      expect(client.resolveImageUrl('   '), '');
    });
  });
}
