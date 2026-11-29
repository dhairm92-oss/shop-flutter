import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// A card the customer saved. Only what the screens show is kept: the brand, the last 4 digits and the
/// expiry. The full number and the security code are checked on the New Card screen and then dropped,
/// they are never written to the phone.
class SavedCard {
  const SavedCard({required this.id, required this.brand, required this.last4, required this.expiry, this.isDefault = false});

  final String id;
  final String brand;
  final String last4;
  final String expiry;
  final bool isDefault;

  SavedCard asDefault(bool value) => SavedCard(id: id, brand: brand, last4: last4, expiry: expiry, isDefault: value);

  Map<String, Object> toJson() => {'id': id, 'brand': brand, 'last4': last4, 'expiry': expiry, 'default': isDefault};

  static SavedCard? fromJson(Object? raw) {
    if (raw is! Map) return null;
    final id = raw['id']?.toString() ?? '';
    final last4 = raw['last4']?.toString() ?? '';
    if (id.isEmpty || last4.length != 4) return null;
    return SavedCard(
      id: id,
      brand: raw['brand']?.toString() ?? 'Card',
      last4: last4,
      expiry: raw['expiry']?.toString() ?? '',
      isDefault: raw['default'] == true,
    );
  }

  /// "**** **** **** 2512"
  String get masked => '**** **** **** $last4';
}

/// The saved cards of this phone (Payment Method, Checkout). Never fails a screen: with no storage
/// (a widget test) the list is simply empty.
class CardStore {
  CardStore._();

  static const String _key = 'saved_cards';

  static Future<List<SavedCard>> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_key);
      if (raw == null || raw.isEmpty) return <SavedCard>[];
      final decoded = jsonDecode(raw);
      if (decoded is! List) return <SavedCard>[];
      final cards = <SavedCard>[];
      for (final item in decoded) {
        final c = SavedCard.fromJson(item);
        if (c != null) cards.add(c);
      }
      return _withOneDefault(cards);
    } catch (_) {
      return <SavedCard>[];
    }
  }

  /// The card used at Checkout (null when none is saved).
  static Future<SavedCard?> defaultCard() async {
    final cards = await load();
    for (final c in cards) {
      if (c.isDefault) return c;
    }
    return null;
  }

  /// Saves a card. The first card becomes the default; a card already saved (same brand, last 4 and
  /// expiry) is not added twice. Returns false when it was a duplicate.
  static Future<bool> add({required String brand, required String last4, required String expiry}) async {
    final cards = await load();
    final exists = cards.any((c) => c.brand == brand && c.last4 == last4 && c.expiry == expiry);
    if (exists) return false;
    final card = SavedCard(
      id: '${DateTime.now().microsecondsSinceEpoch}',
      brand: brand,
      last4: last4,
      expiry: expiry,
      isDefault: cards.isEmpty,
    );
    await _save([...cards, card]);
    return true;
  }

  static Future<void> setDefault(String id) async {
    final cards = await load();
    await _save([for (final c in cards) c.asDefault(c.id == id)]);
  }

  static Future<void> remove(String id) async {
    final cards = await load();
    await _save([for (final c in cards) if (c.id != id) c]);
  }

  /// Forgets every card (Log Out).
  static Future<void> clear() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_key);
    } catch (_) {}
  }

  static List<SavedCard> _withOneDefault(List<SavedCard> cards) {
    if (cards.isEmpty) return cards;
    final first = cards.indexWhere((c) => c.isDefault);
    final keep = first < 0 ? 0 : first;
    return [for (var i = 0; i < cards.length; i++) cards[i].asDefault(i == keep)];
  }

  static Future<void> _save(List<SavedCard> cards) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_key, jsonEncode([for (final c in _withOneDefault(cards)) c.toJson()]));
    } catch (_) {}
  }
}

/// The checks of the New Card form.
class CardRules {
  CardRules._();

  /// The digits of what was typed ("4242 4242 ..." -> "4242...").
  static String digits(String input) => input.replaceAll(RegExp(r'[^0-9]'), '');

  /// Visa, Mastercard, American Express, or just "Card".
  static String brandOf(String number) {
    final d = digits(number);
    if (d.startsWith('4')) return 'VISA';
    if (d.length >= 2) {
      final two = int.tryParse(d.substring(0, 2)) ?? 0;
      if (two >= 51 && two <= 55) return 'Mastercard';
      if (two == 34 || two == 37) return 'Amex';
    }
    if (d.length >= 4) {
      final four = int.tryParse(d.substring(0, 4)) ?? 0;
      if (four >= 2221 && four <= 2720) return 'Mastercard';
    }
    return 'Card';
  }

  /// The Luhn check every real card number passes (catches a mistyped digit).
  static bool luhn(String number) {
    final d = digits(number);
    if (d.length < 12 || d.length > 19) return false;
    var sum = 0;
    var alt = false;
    for (var i = d.length - 1; i >= 0; i--) {
      var n = d.codeUnitAt(i) - 48;
      if (alt) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      alt = !alt;
    }
    return sum % 10 == 0;
  }

  static bool numberOk(String number) {
    final d = digits(number);
    final want = brandOf(d) == 'Amex' ? 15 : 16;
    return (d.length == want || (brandOf(d) == 'Card' && d.length >= 13 && d.length <= 19)) && luhn(d);
  }

  /// "MM/YY" in the future (the card is good until the end of its month).
  static bool expiryOk(String text, {DateTime? now}) {
    final m = RegExp(r'^(\d{2})/(\d{2})$').firstMatch(text.trim());
    if (m == null) return false;
    final month = int.parse(m.group(1)!);
    final year = 2000 + int.parse(m.group(2)!);
    if (month < 1 || month > 12) return false;
    final t = now ?? DateTime.now();
    return year > t.year || (year == t.year && month >= t.month);
  }

  static bool cvcOk(String text, String brand) {
    final d = digits(text);
    return brand == 'Amex' ? d.length == 4 : d.length == 3;
  }
}
