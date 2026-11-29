import 'package:flutter/material.dart';

import '../design/feedback.dart';
import '../services/session_store.dart';
import '../core/account_routes.dart';
import 'account_page.dart';

/// My Details: the name and email of the signed-in customer, and since when they are a member.
/// Read only for now (changing them needs a server endpoint that does not exist yet).
class MyDetailsScreen extends StatelessWidget {
  const MyDetailsScreen({super.key});

  static const String route = AccountRoutes.myDetails;

  static String _since(String? iso) {
    final date = DateTime.tryParse(iso ?? '');
    if (date == null) return '—';
    final m = date.month.toString().padLeft(2, '0');
    final d = date.day.toString().padLeft(2, '0');
    return '${date.year}-$m-$d';
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Map<String, String>?>(
      future: SessionStore.user(),
      builder: (context, snapshot) {
        final user = snapshot.data ?? const <String, String>{};
        String or(String? v) => (v == null || v.isEmpty) ? '—' : v;
        return AccountPage(
          title: say(context, en: 'My Details', ar: 'بياناتي'),
          children: [
            InfoRow(key: const ValueKey('details-name'), label: say(context, en: 'Full Name', ar: 'الاسم الكامل'), value: or(user['name'])),
            InfoRow(key: const ValueKey('details-email'), label: say(context, en: 'Email', ar: 'البريد الإلكتروني'), value: or(user['email'])),
            InfoRow(key: const ValueKey('details-since'), label: say(context, en: 'Member since', ar: 'عضو منذ'), value: _since(user['createdAt'])),
          ],
        );
      },
    );
  }
}
