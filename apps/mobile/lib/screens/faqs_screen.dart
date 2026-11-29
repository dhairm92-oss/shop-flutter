import 'package:flutter/material.dart';

import '../design/feedback.dart';
import '../design/theme.dart';
import '../core/account_routes.dart';
import 'account_page.dart';

/// FAQs: the questions customers ask most, each opens with a tap.
class FaqsScreen extends StatefulWidget {
  const FaqsScreen({super.key});

  static const String route = AccountRoutes.faqs;

  @override
  State<FaqsScreen> createState() => _FaqsScreenState();
}

class _FaqsScreenState extends State<FaqsScreen> {
  final Set<int> _open = <int>{};

  List<(String, String)> _items(BuildContext context) => [
    (
      say(context, en: 'How do I place an order?', ar: 'كيف أقدّم طلباً؟'),
      say(context, en: 'Add items to your cart, open the cart, choose your address and payment method, then tap Place Order.', ar: 'أضف المنتجات إلى السلة، افتح السلة، اختر عنوانك وطريقة الدفع ثم اضغط تأكيد الطلب.'),
    ),
    (
      say(context, en: 'How can I track my order?', ar: 'كيف أتابع طلبي؟'),
      say(context, en: 'Open Account, then My Orders, and tap Track Order. You can see the courier on the map while your order is on its way.', ar: 'افتح الحساب ثم طلباتي واضغط تتبع الطلب. ستشاهد المندوب على الخريطة أثناء توصيل طلبك.'),
    ),
    (
      say(context, en: 'How do I pay?', ar: 'كيف أدفع؟'),
      say(context, en: 'You pay cash to the courier when the order arrives. Cards and Pay are coming soon.', ar: 'تدفع نقداً للمندوب عند وصول الطلب. الدفع بالبطاقة و Pay قريباً.'),
    ),
    (
      say(context, en: 'Can I change my delivery address?', ar: 'هل أستطيع تغيير عنوان التوصيل؟'),
      say(context, en: 'Yes. Add or choose another address in Address Book before you place the order.', ar: 'نعم. أضف عنواناً آخر أو اختره من دفتر العناوين قبل تأكيد الطلب.'),
    ),
    (
      say(context, en: 'How long does delivery take?', ar: 'كم يستغرق التوصيل؟'),
      say(context, en: 'Your order is assigned to a courier as soon as you place it. You are notified at every step.', ar: 'يُسند طلبك إلى مندوب فور تأكيده، وستصلك إشعارات في كل خطوة.'),
    ),
    (
      say(context, en: 'I forgot my password', ar: 'نسيت كلمة المرور'),
      say(context, en: 'On the Login screen tap Forgot password and we will send a 4 digit code to your email.', ar: 'من شاشة تسجيل الدخول اضغط نسيت كلمة المرور وسنرسل رمزاً من 4 أرقام إلى بريدك.'),
    ),
  ];

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary500);
    final items = _items(context);
    return AccountPage(
      title: say(context, en: 'FAQs', ar: 'الأسئلة الشائعة'),
      children: [
        for (var i = 0; i < items.length; i++)
          GestureDetector(
            key: ValueKey('faq-$i'),
            behavior: HitTestBehavior.opaque,
            onTap: () => setState(() => _open.contains(i) ? _open.remove(i) : _open.add(i)),
            child: Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: themed(AppColors.primary100)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(items[i].$1, style: AppText.b2Medium.copyWith(color: ink))),
                      Icon(_open.contains(i) ? Icons.expand_less_rounded : Icons.expand_more_rounded, size: 24, color: grey),
                    ],
                  ),
                  if (_open.contains(i)) ...[
                    const SizedBox(height: 8),
                    Text(items[i].$2, key: ValueKey('faq-answer-$i'), style: AppText.b3Regular.copyWith(color: grey, height: 1.5)),
                  ],
                ],
              ),
            ),
          ),
      ],
    );
  }
}
