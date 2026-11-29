import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Keeps the signed-in session on the phone, so the app opens on Home next time.
class SessionStore {
  SessionStore._();

  static const String _key = 'session_jwt';
  static const String _userKey = 'session_user';

  /// Saves the session token after a login or sign-up (never fails the flow).
  static Future<void> save(String jwt, {Map<String, dynamic>? user}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_key, jwt);
      if (user != null) {
        // only what My Details shows, as plain text
        final shown = <String, String>{
          for (final k in const ['name', 'email', 'createdAt'])
            if (user[k] != null) k: user[k].toString(),
        };
        await prefs.setString(_userKey, jsonEncode(shown));
      }
    } catch (_) {
      // no storage (e.g. a widget test): the user simply signs in again next time
    }
  }

  /// True when a session was saved on this phone.
  static Future<bool> isSignedIn() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return (prefs.getString(_key) ?? '').isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  /// The name, email and join date saved at the last login (null when there are none).
  static Future<Map<String, String>?> user() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_userKey);
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return null;
      return decoded.map((k, v) => MapEntry(k.toString(), v.toString()));
    } catch (_) {
      return null;
    }
  }

  /// Forgets the session (log out).
  static Future<void> clear() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_key);
      await prefs.remove(_userKey);
    } catch (_) {}
  }
}
