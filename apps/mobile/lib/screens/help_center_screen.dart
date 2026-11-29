import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../design/feedback.dart';
import '../design/theme.dart';
import '../core/account_routes.dart';
import 'account_page.dart';
import 'faqs_screen.dart';
import 'support_info.dart';

/// Help Center: the quick answers (FAQs, My Orders) and the shop's contacts, which copy with a tap.
class HelpCenterScreen extends StatelessWidget {
  const HelpCenterScreen({super.key});

  static const String route = AccountRoutes.helpCenter;

  Future<void> _copy(BuildContext context, String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (!context.mounted) return;
    AppFeedback.success(context, say(context, en: 'Copied', ar: 'تم النسخ'));
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final grey = themed(AppColors.primary400);
    Widget chevron() => Icon(
      Directionality.of(context) == TextDirection.rtl ? Icons.chevron_left : Icons.chevron_right,
      size: 22,
      color: grey,
    );
    return AccountPage(
      title: say(context, en: 'Help Center', ar: 'مركز المساعدة'),
      children: [
        ActionRow(
          key: const ValueKey('help-faqs'),
          icon: Icons.help_outline_rounded,
          title: say(context, en: 'FAQs', ar: 'الأسئلة الشائعة'),
          subtitle: say(context, en: 'Quick answers to common questions', ar: 'إجابات سريعة عن الأسئلة الشائعة'),
          trailing: chevron(),
          onTap: () => Navigator.of(context).pushNamed(FaqsScreen.route),
        ),
        ActionRow(
          key: const ValueKey('help-orders'),
          icon: Icons.inventory_2_outlined,
          title: say(context, en: 'My Orders', ar: 'طلباتي'),
          subtitle: say(context, en: 'Check or track an order', ar: 'تحقق من طلب أو تتبّعه'),
          trailing: chevron(),
          onTap: () => Navigator.of(context).pushNamed('/my-orders'),
        ),
        ActionRow(
          key: const ValueKey('help-chat'),
          icon: Icons.headset_mic_outlined,
          title: say(context, en: 'Customer Service', ar: 'خدمة العملاء'),
          subtitle: say(context, en: 'Chat with us', ar: 'تحدث معنا'),
          trailing: chevron(),
          onTap: () => Navigator.of(context).pushNamed(AccountRoutes.customerService),
        ),
        if (SupportInfo.email.isNotEmpty)
          ActionRow(
            key: const ValueKey('help-email'),
            icon: Icons.mail_outline_rounded,
            title: say(context, en: 'Email us', ar: 'راسلنا'),
            subtitle: SupportInfo.email,
            trailing: Icon(Icons.copy_rounded, size: 20, color: grey),
            onTap: () => _copy(context, SupportInfo.email),
          ),
        if (SupportInfo.phone.isNotEmpty)
          ActionRow(
            key: const ValueKey('help-phone'),
            icon: Icons.phone_outlined,
            title: say(context, en: 'Call us', ar: 'اتصل بنا'),
            subtitle: SupportInfo.phone,
            trailing: Icon(Icons.copy_rounded, size: 20, color: grey),
            onTap: () => _copy(context, SupportInfo.phone),
          ),
      ],
    );
  }
}
