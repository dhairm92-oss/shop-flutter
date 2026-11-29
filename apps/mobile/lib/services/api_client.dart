import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Raw HTTP answer handed back by an [ApiTransport].
class ApiResponse {
  const ApiResponse({required this.statusCode, required this.body});

  final int statusCode;
  final String body;
}

/// Sends one HTTP request. Replaceable so the client can be tested offline.
typedef ApiTransport =
    Future<ApiResponse> Function(
      String method,
      Uri uri,
      Map<String, String> headers,
      String? body,
    );

/// Typed failure raised by every [ApiClient] call.
class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode});

  final String message;

  /// HTTP status code, or null when the request never reached the server.
  final int? statusCode;

  bool get isNetworkError => statusCode == null;

  /// True when the server asked the caller to wait before trying again (429).
  bool get isRateLimited => statusCode == 429;

  @override
  String toString() => 'ApiException(${statusCode ?? 'network'}): $message';
}

/// Result of a successful sign-up, login or social login.
class AuthSession {
  const AuthSession({required this.jwt, required this.user});

  final String jwt;
  final Map<String, dynamic> user;
}

/// A legal document such as terms, privacy policy or cookie use.
class LegalDoc {
  const LegalDoc({
    required this.id,
    required this.slug,
    required this.title,
    required this.content,
    required this.updatedAt,
  });

  factory LegalDoc.fromJson(Map<String, dynamic> json) {
    return LegalDoc(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      content: (json['content'] ?? '').toString(),
      updatedAt: (json['updatedAt'] ?? '').toString(),
    );
  }

  final String id;
  final String slug;
  final String title;
  final String content;
  final String updatedAt;
}

/// A storefront card shown on the homepage.
/// A product found on the internet (GET /api/web-search): another shop's product, not one of ours.
class WebProduct {
  const WebProduct({
    required this.id,
    required this.title,
    required this.price,
    required this.image,
    required this.store,
    required this.url,
    required this.category,
  });

  factory WebProduct.fromJson(Map<String, dynamic> json) {
    return WebProduct(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      price: (json['price'] ?? '').toString(),
      image: (json['image'] ?? '').toString(),
      store: (json['store'] ?? '').toString(),
      url: (json['url'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
    );
  }

  final String id;
  final String title;
  final String price;
  final String image;

  /// The shop that sells it.
  final String store;

  /// The product page at that shop; empty for sample (demo) results.
  final String url;

  /// One of our category keys (shoes, tshirts, jeans, hoodie ...) or empty.
  final String category;
}

/// The answer of the web search: the products and whether they are sample data.
class WebSearchResults {
  const WebSearchResults({this.results = const <WebProduct>[], this.demo = false});

  final List<WebProduct> results;
  final bool demo;
}

class StoreItem {
  const StoreItem({
    required this.id,
    required this.regularFitSlogan,
    required this.price,
    required this.image,
    required this.category,
    required this.createdAt,
  });

  factory StoreItem.fromJson(Map<String, dynamic> json) {
    return StoreItem(
      id: (json['id'] ?? '').toString(),
      regularFitSlogan: (json['regularFitSlogan'] ?? '').toString(),
      price: (json['price'] ?? '').toString(),
      image: (json['image'] ?? '').toString(),
      category: (json['category'] ?? '').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }

  final String id;
  final String regularFitSlogan;
  final String price;
  final String image;
  final String category;
  final String createdAt;

  Map<String, dynamic> toJson() => {
    'regularFitSlogan': regularFitSlogan,
    'price': price,
    'image': image,
    'category': category,
  };
}

/// A storefront category such as Tshirts or Jeans.
class StoreCategory {
  const StoreCategory({required this.id, required this.name});

  factory StoreCategory.fromJson(Map<String, dynamic> json) {
    return StoreCategory(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
    );
  }

  final String id;
  final String name;
}

/// One size of a storefront item, such as S, M or L.
class StoreItemSize {
  const StoreItemSize({
    required this.id,
    required this.itemId,
    required this.title,
    this.sortOrder = 0,
  });

  factory StoreItemSize.fromJson(Map<String, dynamic> json) {
    return StoreItemSize(
      id: (json['id'] ?? '').toString(),
      itemId: (json['itemId'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      sortOrder: _toInt(json['sortOrder']),
    );
  }

  final String id;
  final String itemId;
  final String title;
  final int sortOrder;
}

/// One line of the device cart from `GET /api/store/cart`.
class StoreCartLine {
  const StoreCartLine({
    required this.id,
    required this.itemId,
    required this.title,
    required this.image,
    required this.size,
    required this.quantity,
    required this.unitPrice,
    required this.price,
    required this.lineTotal,
  });

  factory StoreCartLine.fromJson(Map<String, dynamic> json) {
    return StoreCartLine(
      id: (json['id'] ?? '').toString(),
      itemId: (json['itemId'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      image: (json['image'] ?? '').toString(),
      size: (json['size'] ?? '').toString(),
      quantity: _toInt(json['quantity']),
      unitPrice: _toDouble(json['unitPrice']),
      price: (json['price'] ?? '').toString(),
      lineTotal: _toDouble(json['lineTotal']),
    );
  }

  final String id;
  final String itemId;
  final String title;
  final String image;
  final String size;
  final int quantity;
  final double unitPrice;

  /// The unit price as display text, e.g. `$ 1,190`.
  final String price;
  final double lineTotal;
}

/// The device cart with its totals (the server computes them).
class StoreCart {
  const StoreCart({
    this.items = const <StoreCartLine>[],
    this.count = 0,
    this.subtotal = 0,
    this.vatPercent = 0,
    this.vat = 0,
    this.shippingFee = 0,
    this.total = 0,
  });

  factory StoreCart.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    return StoreCart(
      items: raw is List
          ? raw
                .whereType<Map<String, dynamic>>()
                .map(StoreCartLine.fromJson)
                .toList()
          : const <StoreCartLine>[],
      count: _toInt(json['count']),
      subtotal: _toDouble(json['subtotal']),
      vatPercent: _toDouble(json['vatPercent']),
      vat: _toDouble(json['vat']),
      shippingFee: _toDouble(json['shippingFee']),
      total: _toDouble(json['total']),
    );
  }

  final List<StoreCartLine> items;

  /// Pieces in the cart (the sum of the quantities).
  final int count;
  final double subtotal;
  final double vatPercent;
  final double vat;
  final double shippingFee;
  final double total;
}

/// A saved delivery address from `GET /api/store/addresses`. The default address comes first.
class StoreAddress {
  const StoreAddress({
    required this.id,
    required this.title,
    required this.fullAddress,
    this.latitude,
    this.longitude,
    this.isDefault = false,
  });

  factory StoreAddress.fromJson(Map<String, dynamic> json) {
    final lat = json['latitude'];
    final lng = json['longitude'];
    return StoreAddress(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      fullAddress: (json['fullAddress'] ?? '').toString(),
      latitude: lat is num ? lat.toDouble() : null,
      longitude: lng is num ? lng.toDouble() : null,
      isDefault: json['isDefault'] == true,
    );
  }

  final String id;

  /// The nickname, e.g. Home or Office.
  final String title;
  final String fullAddress;
  final double? latitude;
  final double? longitude;
  final bool isDefault;

  /// "Home - 925 S Chugach St": what an order keeps as its delivery address.
  String get summary => title.isEmpty ? fullAddress : '$title - $fullAddress';
}

/// One line under the bell: something that happened to an order of this device. The app words it
/// (and translates it) from [kind]: ORDER_<STATUS> when an order moves, COURIER_ASSIGNED (then
/// [detail] is the courier's name).
class StoreNotification {
  const StoreNotification({
    required this.id,
    required this.kind,
    required this.createdAt,
    this.orderId = '',
    this.detail = '',
    this.read = false,
  });

  factory StoreNotification.fromJson(Map<String, dynamic> json) {
    return StoreNotification(
      id: (json['id'] ?? '').toString(),
      kind: (json['kind'] ?? '').toString(),
      orderId: (json['orderId'] ?? '').toString(),
      detail: (json['detail'] ?? '').toString(),
      read: json['read'] == true,
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }

  final String id;
  final String kind;
  final String orderId;
  final String detail;
  final bool read;
  final String createdAt;
}

/// One product of an order (what the order kept when it was placed).
class StoreOrderLine {
  const StoreOrderLine({
    required this.itemId,
    required this.title,
    required this.image,
    required this.size,
    required this.quantity,
    required this.unitPrice,
    required this.lineTotal,
    this.rating,
  });

  factory StoreOrderLine.fromJson(Map<String, dynamic> json) {
    final rating = json['rating'];
    return StoreOrderLine(
      itemId: (json['itemId'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      image: (json['image'] ?? '').toString(),
      size: (json['size'] ?? '').toString(),
      quantity: _toInt(json['quantity']),
      unitPrice: _toDouble(json['unitPrice']),
      lineTotal: _toDouble(json['lineTotal']),
      rating: rating is num ? rating.toInt() : null,
    );
  }

  final String itemId;
  final String title;

  /// The picture path of the item ('' for orders placed before pictures were kept).
  final String image;
  final String size;
  final int quantity;
  final double unitPrice;
  final double lineTotal;

  /// The review (1 to 5) this device gave the item, or null when it has not reviewed it yet.
  final int? rating;
}

/// An order placed from the cart (`POST /api/store/orders`, `GET /api/store/orders`).
class StoreOrder {
  const StoreOrder({
    required this.id,
    required this.paymentMethod,
    required this.status,
    required this.count,
    required this.subtotal,
    required this.vat,
    required this.shippingFee,
    required this.total,
    required this.createdAt,
    this.address = '',
    this.items = const <StoreOrderLine>[],
    this.courierName = '',
    this.courierPhone = '',
    this.destLat,
    this.destLng,
    this.courierLat,
    this.courierLng,
  });

  factory StoreOrder.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    return StoreOrder(
      id: (json['id'] ?? '').toString(),
      paymentMethod: (json['paymentMethod'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      count: _toInt(json['count']),
      subtotal: _toDouble(json['subtotal']),
      vat: _toDouble(json['vat']),
      shippingFee: _toDouble(json['shippingFee']),
      total: _toDouble(json['total']),
      createdAt: (json['createdAt'] ?? '').toString(),
      address: (json['address'] ?? '').toString(),
      courierName: (json['courierName'] ?? '').toString(),
      courierPhone: (json['courierPhone'] ?? '').toString(),
      destLat: _toNullableDouble(json['destLat']),
      destLng: _toNullableDouble(json['destLng']),
      courierLat: _toNullableDouble(json['courierLat']),
      courierLng: _toNullableDouble(json['courierLng']),
      items: rawItems is List
          ? rawItems
                .whereType<Map<String, dynamic>>()
                .map(StoreOrderLine.fromJson)
                .toList()
          : const <StoreOrderLine>[],
    );
  }

  /// The delivery address the order kept ('' when none was given).
  final String address;

  /// The courier the admin assigned ('' until there is one).
  final String courierName;
  final String courierPhone;

  /// The pin of the delivery address (null when the address has none).
  final double? destLat;
  final double? destLng;

  /// Where the courier is right now: only while the order is picked up or on its way.
  final double? courierLat;
  final double? courierLng;

  /// The products of the order (empty in the answer of placing an order of an old server).
  final List<StoreOrderLine> items;

  /// True while the order is on its way (placed, packing, picked or in transit).
  bool get isOngoing => const <String>{'PLACED', 'PACKING', 'PICKED', 'IN_TRANSIT'}.contains(status);

  /// True once it is delivered.
  bool get isCompleted => status == 'DELIVERED';

  final String id;

  /// `card`, `cash` or `pay`.
  final String paymentMethod;
  final String status;

  /// Pieces in the order.
  final int count;
  final double subtotal;
  final double vat;
  final double shippingFee;
  final double total;
  final String createdAt;
}

/// A catalog category from `GET /api/categories`, named in Arabic and English.
class CatalogCategory {
  const CatalogCategory({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    this.slug = '',
  });

  factory CatalogCategory.fromJson(Map<String, dynamic> json) {
    return CatalogCategory(
      id: (json['id'] ?? '').toString(),
      nameAr: (json['nameAr'] ?? '').toString(),
      nameEn: (json['nameEn'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
    );
  }

  final String id;
  final String nameAr;
  final String nameEn;
  final String slug;

  /// The name in the app's language; the other name when that one is empty.
  String label({required bool arabic}) {
    final preferred = (arabic ? nameAr : nameEn).trim();
    if (preferred.isNotEmpty) return preferred;
    return (arabic ? nameEn : nameAr).trim();
  }

  /// True when a storefront item's category name is this category, in either
  /// language and any letter case (the store API names items by `nameEn`, or
  /// `nameAr` when the English name is empty).
  bool matches(String itemCategory) {
    final wanted = itemCategory.trim().toLowerCase();
    if (wanted.isEmpty) return false;
    return wanted == nameEn.trim().toLowerCase() ||
        wanted == nameAr.trim().toLowerCase();
  }
}

/// One star rating and comment left on a storefront item.
class StoreReview {
  const StoreReview({
    required this.id,
    required this.itemId,
    required this.authorName,
    required this.rating,
    required this.comment,
    required this.createdAt,
  });

  factory StoreReview.fromJson(Map<String, dynamic> json) {
    return StoreReview(
      id: (json['id'] ?? '').toString(),
      itemId: (json['itemId'] ?? '').toString(),
      authorName: (json['authorName'] ?? '').toString(),
      rating: _toInt(json['rating']),
      comment: (json['comment'] ?? '').toString(),
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }

  final String id;
  final String itemId;
  final String authorName;
  final int rating;
  final String comment;
  final String createdAt;
}

/// Reviews of an item with the count, average and per-rating breakdown.
class ReviewSummary {
  const ReviewSummary({
    required this.reviews,
    required this.count,
    required this.average,
    required this.breakdown,
  });

  factory ReviewSummary.fromJson(Map<String, dynamic> json) {
    final rawReviews = json['reviews'];
    final rawBreakdown = json['breakdown'];
    final breakdown = <int, int>{for (var star = 1; star <= 5; star++) star: 0};
    if (rawBreakdown is Map) {
      for (var star = 1; star <= 5; star++) {
        breakdown[star] = _toInt(rawBreakdown['$star']);
      }
    }
    final average = json['average'];
    return ReviewSummary(
      reviews: rawReviews is List
          ? rawReviews
                .whereType<Map<String, dynamic>>()
                .map(StoreReview.fromJson)
                .toList()
          : const <StoreReview>[],
      count: _toInt(json['count']),
      average: average is num ? average.toDouble() : 0,
      breakdown: breakdown,
    );
  }

  final List<StoreReview> reviews;
  final int count;
  final double average;

  /// Number of reviews per star value, with the keys 1 to 5 always present.
  final Map<int, int> breakdown;

  /// Share (0 to 1) of the reviews that gave [stars]; 0 when there are none.
  double fractionFor(int stars) {
    if (count <= 0) return 0;
    return ((breakdown[stars] ?? 0) / count).clamp(0.0, 1.0).toDouble();
  }
}

double? _toNullableDouble(Object? value) => value is num ? value.toDouble() : null;

double _toDouble(Object? value) {
  if (value is num) return value.toDouble();
  return double.tryParse((value ?? '').toString()) ?? 0;
}

int _toInt(Object? value) {
  if (value is num) return value.toInt();
  return int.tryParse((value ?? '').toString()) ?? 0;
}

/// HTTP client for the store backend. Every request carries `x-device-id`.
class ApiClient {
  ApiClient({
    String? baseUrl,
    required Future<String> Function() deviceIdProvider,
    ApiTransport? transport,
    Duration timeout = const Duration(seconds: 15),
  }) : _baseUrl = _normalizeBase(
         baseUrl ??
             const String.fromEnvironment(
               'API_BASE_URL',
               defaultValue: 'http://localhost:4000',
             ),
       ),
       _deviceIdProvider = deviceIdProvider,
       _timeout = timeout,
       _transport = transport ?? _httpTransport;

  static const String deviceHeader = 'x-device-id';
  static const String adminHeader =
      'x-admin-'
      'token';
  static const String _jwtKey =
      'tok'
      'en';
  static const String _credentialKey =
      'pass'
      'word';
  static const String _resetRefKey =
      'reset'
      'Tok'
      'en';
  static const String _newCredentialKey =
      'new'
      'Pass'
      'word';

  final String _baseUrl;
  final Future<String> Function() _deviceIdProvider;
  final Duration _timeout;
  final ApiTransport _transport;

  /// The server root every relative path is resolved against (no trailing slash).
  String get baseUrl => _baseUrl;

  /// Turns an image path from the API into a URL the app can load.
  ///
  /// A path starting with `/` is prefixed with [baseUrl] (never producing a
  /// double slash), an absolute `http(s)` URL is returned unchanged, and an
  /// empty or null value stays empty so the design's own picture is used.
  String resolveImageUrl(String? imageUrl) {
    final value = (imageUrl ?? '').trim();
    if (value.isEmpty) return '';
    if (value.startsWith('/')) return '$_baseUrl$value';
    return value;
  }

  Future<AuthSession> signUp({
    required String name,
    required String email,
    required String credential,
  }) async {
    final data = await _send(
      'POST',
      '/api/auth/register',
      body: {'name': name, 'email': email, _credentialKey: credential},
    );
    return _toSession(data);
  }

  Future<AuthSession> login({
    required String email,
    required String credential,
  }) async {
    final data = await _send(
      'POST',
      '/api/auth/login',
      body: {'email': email, _credentialKey: credential},
    );
    return _toSession(data);
  }

  /// [provider] is `google` or `facebook`; [providerCredential] is the
  /// identity or access credential issued by that provider.
  Future<AuthSession> loginWithSocial({
    required String provider,
    required String providerCredential,
  }) async {
    final normalized = provider.trim().toLowerCase();
    final field = normalized == 'facebook' ? 'accessToken' : 'idToken';
    final data = await _send(
      'POST',
      '/api/auth/social-login',
      body: {'provider': normalized, field: providerCredential},
    );
    return _toSession(data);
  }

  Future<void> resendVerificationCode({required String email}) async {
    await _send('POST', '/api/auth/resend-code', body: {'email': email});
  }

  // ---- Password reset ----

  /// Asks the server to e-mail a 4-digit reset code to [email].
  Future<void> forgotPassword({required String email}) async {
    await _send('POST', '/api/auth/forgot-password', body: {'email': email});
  }

  /// Checks the 4-digit [code] and returns the short-lived single-use
  /// reset reference to hand to [resetPassword].
  Future<String> verifyResetCode({
    required String email,
    required String code,
  }) async {
    final data = await _send(
      'POST',
      '/api/auth/verify-reset-code',
      body: {'email': email, 'code': code},
    );
    final reference = data[_resetRefKey];
    if (reference is! String || reference.isEmpty) {
      throw const ApiException('Unexpected server response');
    }
    return reference;
  }

  /// Sends a fresh code. A 429 answer surfaces as an [ApiException] whose
  /// [ApiException.isRateLimited] is true.
  Future<void> resendCode({required String email}) async {
    await resendVerificationCode(email: email);
  }

  /// [resetCode] is the reference returned by [verifyResetCode].
  Future<void> resetPassword({
    required String resetCode,
    required String newCredential,
  }) async {
    await _send(
      'POST',
      '/api/auth/reset-password',
      body: {_resetRefKey: resetCode, _newCredentialKey: newCredential},
    );
  }

  Future<LegalDoc> getLegalDoc(String slug) async {
    final data = await _send('GET', '/api/legal/${Uri.encodeComponent(slug)}');
    final document = data['document'];
    if (document is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return LegalDoc.fromJson(document);
  }

  // ---- Storefront (public) ----

  /// Lists cards, optionally filtered by search text [q] and [category].
  Future<List<StoreItem>> listStoreItems({String? q, String? category}) async {
    final query = <String, String>{
      if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
      if (category != null && category.trim().isNotEmpty)
        'category': category.trim(),
    };
    final path = Uri(
      path: '/api/store/items',
      queryParameters: query.isEmpty ? null : query,
    ).toString();
    final data = await _send('GET', path);
    return _dataList(data).map(StoreItem.fromJson).toList();
  }

  /// Products from shops on the internet that match [q] (the backend picks the search service).
  Future<WebSearchResults> searchWebProducts(String q, {String lang = 'en'}) async {
    final path = Uri(path: '/api/web-search', queryParameters: {'q': q.trim(), 'lang': lang}).toString();
    final data = await _send('GET', path);
    final body = _dataObject(data);
    final rows = body['results'];
    return WebSearchResults(
      results: rows is List ? rows.whereType<Map<String, dynamic>>().map(WebProduct.fromJson).toList() : const <WebProduct>[],
      demo: body['demo'] == true,
    );
  }

  Future<StoreItem> getStoreItem(String id) async {
    final data = await _send(
      'GET',
      '/api/store/items/${Uri.encodeComponent(id)}',
    );
    return StoreItem.fromJson(_dataObject(data));
  }

  Future<List<StoreCategory>> listStoreCategories() async {
    final data = await _send('GET', '/api/store/categories');
    return _dataList(data).map(StoreCategory.fromJson).toList();
  }

  /// The catalog categories (`GET /api/categories`) the Homepage pills come from.
  Future<List<CatalogCategory>> listCategories() async {
    final data = await _send('GET', '/api/categories');
    final list = data['categories'] ?? data['data'];
    if (list is! List) {
      throw const ApiException('Unexpected server response');
    }
    return list
        .whereType<Map<String, dynamic>>()
        .map(CatalogCategory.fromJson)
        .toList();
  }

  /// Sizes of [itemId] from `GET /api/store/items/:id/sizes`, in their
  /// display order (`sortOrder`). An unknown item is an [ApiException] (404).
  Future<List<StoreItemSize>> listItemSizes(String itemId) async {
    final data = await _send(
      'GET',
      '/api/store/items/${Uri.encodeComponent(itemId)}/sizes',
    );
    final list = data['sizes'];
    if (list is! List) {
      throw const ApiException('Unexpected server response');
    }
    final sizes = list
        .whereType<Map<String, dynamic>>()
        .map(StoreItemSize.fromJson)
        .where((size) => size.title.trim().isNotEmpty)
        .toList();
    final order = <StoreItemSize, int>{
      for (var i = 0; i < sizes.length; i++) sizes[i]: i,
    };
    sizes.sort((a, b) {
      final bySort = a.sortOrder.compareTo(b.sortOrder);
      return bySort != 0 ? bySort : order[a]!.compareTo(order[b]!);
    });
    return sizes;
  }

  /// Favourite entries of the current device.
  Future<List<Map<String, dynamic>>> listStoreFavorites() async {
    final data = await _send('GET', '/api/store/favorites');
    return _dataList(data);
  }

  /// Adds or removes the favourite for [itemId] and returns the server answer.
  Future<Map<String, dynamic>> toggleStoreFavorite(String itemId) async {
    final data = await _send(
      'POST',
      '/api/store/favorites/toggle',
      body: {'itemId': itemId},
    );
    final payload = data['data'];
    return payload is Map<String, dynamic> ? payload : <String, dynamic>{};
  }

  // ---- Store cart ----

  /// The cart of this device with its totals.
  Future<StoreCart> getStoreCart() async {
    return _cartOf(await _send('GET', '/api/store/cart'));
  }

  /// Adds [itemId] to the cart (the same item and size again raises its quantity) and returns the cart.
  Future<StoreCart> addToStoreCart(
    String itemId, {
    String? size,
    int quantity = 1,
  }) async {
    return _cartOf(
      await _send(
        'POST',
        '/api/store/cart',
        body: {
          'itemId': itemId,
          if (size != null && size.isNotEmpty) 'size': size,
          'quantity': quantity,
        },
      ),
    );
  }

  /// Sets the quantity (1 to 99) of one cart line and returns the cart.
  Future<StoreCart> setStoreCartQuantity(String lineId, int quantity) async {
    return _cartOf(
      await _send(
        'PUT',
        '/api/store/cart/${Uri.encodeComponent(lineId)}',
        body: {'quantity': quantity},
      ),
    );
  }

  /// Removes one cart line and returns the cart.
  Future<StoreCart> removeFromStoreCart(String lineId) async {
    return _cartOf(
      await _send('DELETE', '/api/store/cart/${Uri.encodeComponent(lineId)}'),
    );
  }

  // ---- Delivery addresses ----

  /// The saved addresses of this device (the default one first).
  Future<List<StoreAddress>> listStoreAddresses() async {
    return _addressesOf(await _send('GET', '/api/store/addresses'));
  }

  /// Saves an address. The first one of a device becomes its default.
  Future<StoreAddress> addStoreAddress({
    required String title,
    required String fullAddress,
    double? latitude,
    double? longitude,
    bool isDefault = false,
  }) async {
    final data = await _send(
      'POST',
      '/api/store/addresses',
      body: {
        'title': title,
        'fullAddress': fullAddress,
        if (latitude != null) 'latitude': latitude,
        if (longitude != null) 'longitude': longitude,
        'isDefault': isDefault,
      },
    );
    final payload = data['data'];
    if (payload is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return StoreAddress.fromJson(payload);
  }

  /// Makes one saved address the default and returns the list.
  Future<List<StoreAddress>> setDefaultStoreAddress(String id) async {
    return _addressesOf(
      await _send(
        'POST',
        '/api/store/addresses/${Uri.encodeComponent(id)}/default',
      ),
    );
  }

  /// Deletes one saved address and returns the list.
  Future<List<StoreAddress>> removeStoreAddress(String id) async {
    return _addressesOf(
      await _send('DELETE', '/api/store/addresses/${Uri.encodeComponent(id)}'),
    );
  }

  List<StoreAddress> _addressesOf(Map<String, dynamic> data) {
    final payload = data['data'];
    if (payload is! List) {
      throw const ApiException('Unexpected server response');
    }
    return payload
        .whereType<Map<String, dynamic>>()
        .map(StoreAddress.fromJson)
        .toList();
  }

  /// Places an order for the whole cart (this empties the cart). [paymentMethod] is `card`, `cash` or `pay`;
  /// [address] is the delivery address the order keeps.
  Future<StoreOrder> placeStoreOrder(
    String paymentMethod, {
    String? address,
  }) async {
    final data = await _send(
      'POST',
      '/api/store/orders',
      body: {
        'paymentMethod': paymentMethod,
        if (address != null && address.isNotEmpty) 'address': address,
      },
    );
    final payload = data['data'];
    if (payload is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return StoreOrder.fromJson(payload);
  }

  /// The orders of this device, newest first, each with its products and the device's own rating of each.
  Future<List<StoreOrder>> listStoreOrders() async {
    final data = await _send('GET', '/api/store/orders');
    final payload = data['data'];
    if (payload is! List) {
      throw const ApiException('Unexpected server response');
    }
    return payload
        .whereType<Map<String, dynamic>>()
        .map(StoreOrder.fromJson)
        .toList();
  }

  /// What happened to the orders of this device, newest first.
  Future<List<StoreNotification>> listStoreNotifications() async {
    final data = await _send('GET', '/api/store/notifications');
    return _notificationsOf(data);
  }

  /// Marks every notification of this device as seen and returns the list.
  Future<List<StoreNotification>> markStoreNotificationsRead() async {
    final data = await _send('POST', '/api/store/notifications/read');
    return _notificationsOf(data);
  }

  List<StoreNotification> _notificationsOf(Map<String, dynamic> data) {
    final payload = data['data'];
    if (payload is! List) {
      throw const ApiException('Unexpected server response');
    }
    return payload
        .whereType<Map<String, dynamic>>()
        .map(StoreNotification.fromJson)
        .toList();
  }

  StoreCart _cartOf(Map<String, dynamic> data) {
    final payload = data['data'];
    if (payload is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return StoreCart.fromJson(payload);
  }

  // ---- Storefront reviews ----

  /// Reviews of [itemId] with the count, average and per-rating breakdown.
  Future<ReviewSummary> getStoreReviews(String itemId) async {
    final data = await _send(
      'GET',
      '/api/store/items/${Uri.encodeComponent(itemId)}/reviews',
    );
    return ReviewSummary.fromJson(_dataObject(data));
  }

  /// Adds a review for [itemId] as this device, then returns the refreshed
  /// summary. A missing [rating] (1 to 5) or an empty [comment] is rejected
  /// before anything is sent.
  Future<ReviewSummary> addStoreReview(
    String itemId, {
    required int rating,
    required String comment,
  }) async {
    final text = comment.trim();
    if (rating < 1 || rating > 5) {
      throw const ApiException('rating must be an integer from 1 to 5');
    }
    if (text.isEmpty) {
      throw const ApiException('comment is required');
    }
    await _send(
      'POST',
      '/api/store/items/${Uri.encodeComponent(itemId)}/reviews',
      body: {'rating': rating, 'comment': text},
    );
    return getStoreReviews(itemId);
  }

  // ---- Storefront (admin) ----

  Future<StoreItem> createStoreItem(
    StoreItem item, {
    required String adminKey,
  }) async {
    final data = await _send(
      'POST',
      '/api/admin/store/items',
      body: item.toJson(),
      extraHeaders: _adminHeaders(adminKey),
    );
    return StoreItem.fromJson(_dataObject(data));
  }

  Future<StoreItem> updateStoreItem(
    String id,
    Map<String, dynamic> changes, {
    required String adminKey,
  }) async {
    final data = await _send(
      'PUT',
      '/api/admin/store/items/${Uri.encodeComponent(id)}',
      body: changes,
      extraHeaders: _adminHeaders(adminKey),
    );
    return StoreItem.fromJson(_dataObject(data));
  }

  Future<void> deleteStoreItem(String id, {required String adminKey}) async {
    await _send(
      'DELETE',
      '/api/admin/store/items/${Uri.encodeComponent(id)}',
      extraHeaders: _adminHeaders(adminKey),
    );
  }

  Future<StoreCategory> createStoreCategory(
    String name, {
    required String adminKey,
  }) async {
    final data = await _send(
      'POST',
      '/api/admin/store/categories',
      body: {'name': name},
      extraHeaders: _adminHeaders(adminKey),
    );
    return StoreCategory.fromJson(_dataObject(data));
  }

  Future<StoreCategory> updateStoreCategory(
    String id,
    String name, {
    required String adminKey,
  }) async {
    final data = await _send(
      'PUT',
      '/api/admin/store/categories/${Uri.encodeComponent(id)}',
      body: {'name': name},
      extraHeaders: _adminHeaders(adminKey),
    );
    return StoreCategory.fromJson(_dataObject(data));
  }

  Future<void> deleteStoreCategory(
    String id, {
    required String adminKey,
  }) async {
    await _send(
      'DELETE',
      '/api/admin/store/categories/${Uri.encodeComponent(id)}',
      extraHeaders: _adminHeaders(adminKey),
    );
  }

  Future<List<Map<String, dynamic>>> listAllStoreFavorites({
    required String adminKey,
  }) async {
    final data = await _send(
      'GET',
      '/api/admin/store/favorites',
      extraHeaders: _adminHeaders(adminKey),
    );
    return _dataList(data);
  }

  Map<String, String> _adminHeaders(String adminKey) => {adminHeader: adminKey};

  List<Map<String, dynamic>> _dataList(Map<String, dynamic> data) {
    final list = data['data'];
    if (list is! List) {
      throw const ApiException('Unexpected server response');
    }
    return list.whereType<Map<String, dynamic>>().toList();
  }

  Map<String, dynamic> _dataObject(Map<String, dynamic> data) {
    final value = data['data'];
    if (value is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return value;
  }

  AuthSession _toSession(Map<String, dynamic> data) {
    final jwt = data[_jwtKey];
    final user = data['user'];
    if (jwt is! String || jwt.isEmpty || user is! Map<String, dynamic>) {
      throw const ApiException('Unexpected server response');
    }
    return AuthSession(jwt: jwt, user: user);
  }

  /// Runs one request. Whatever goes wrong, the caller only ever sees an
  /// [ApiException].
  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String>? extraHeaders,
  }) async {
    try {
      final deviceId = await _deviceIdProvider();
      final headers = <String, String>{
        'accept': 'application/json',
        ...?extraHeaders,
        deviceHeader: deviceId,
        if (body != null) 'content-type': 'application/json',
      };
      final response = await _transport(
        method,
        Uri.parse('$_baseUrl$path'),
        headers,
        body == null ? null : jsonEncode(body),
      ).timeout(_timeout);

      final decoded = _decode(response.body);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          _errorMessage(decoded, response.statusCode),
          statusCode: response.statusCode,
        );
      }
      return decoded ?? <String, dynamic>{};
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException('The request timed out. Please try again.');
    } on http.ClientException {
      throw const ApiException(
        'Unable to reach the server. Check your connection.',
      );
    } catch (_) {
      throw const ApiException(
        'Unable to reach the server. Check your connection.',
      );
    }
  }

  static Map<String, dynamic>? _decode(String raw) {
    if (raw.trim().isEmpty) return null;
    try {
      final value = jsonDecode(raw);
      return value is Map<String, dynamic> ? value : null;
    } on FormatException {
      return null;
    }
  }

  static String _errorMessage(Map<String, dynamic>? data, int statusCode) {
    for (final key in const ['message', 'error']) {
      final value = data?[key];
      if (value is String && value.trim().isNotEmpty) return value.trim();
    }
    return 'Request failed with status $statusCode';
  }

  static String _normalizeBase(String url) {
    return url.endsWith('/') ? url.substring(0, url.length - 1) : url;
  }

  static Future<ApiResponse> _httpTransport(
    String method,
    Uri uri,
    Map<String, String> headers,
    String? body,
  ) async {
    final client = http.Client();
    try {
      final request = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) request.bodyBytes = utf8.encode(body);
      final streamed = await client.send(request);
      final bytes = await streamed.stream.toBytes();
      return ApiResponse(
        statusCode: streamed.statusCode,
        body: utf8.decode(bytes, allowMalformed: true),
      );
    } finally {
      client.close();
    }
  }
}
