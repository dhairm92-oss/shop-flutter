import 'package:flutter/material.dart';

import '../core/account_routes.dart';
import '../design/feedback.dart';
import '../design/theme.dart';
import '../services/card_store.dart';
import 'account_page.dart';

/// Payment Method: the saved cards (one is the default, the one Checkout uses), Add New Card, and the other
/// ways to pay (Cash works today, Pay comes later).
class PaymentMethodsScreen extends StatefulWidget {
  const PaymentMethodsScreen({super.key});

  static const String route = AccountRoutes.paymentMethods;

  @override
  State<PaymentMethodsScreen> createState() => _PaymentMethodsScreenState();
}

class _PaymentMethodsScreenState extends State<PaymentMethodsScreen> {
  List<SavedCard> _cards = const <SavedCard>[];

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    final cards = await CardStore.load();
    if (!mounted) return;
    setState(() => _cards = cards);
  }

  Future<void> _choose(SavedCard card) async {
    if (card.isDefault) return;
    await CardStore.setDefault(card.id);
    await _reload();
  }

  Future<void> _addNew() async {
    await Navigator.of(context).pushNamed(AccountRoutes.newCard);
    await _reload();
  }

  Future<void> _remove(SavedCard card) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        key: const ValueKey('card-remove-dialog'),
        title: Text(say(ctx, en: 'Remove this card?', ar: 'إزالة هذه البطاقة؟')),
        content: Text('${card.brand} ${card.masked}'),
        actions: [
          TextButton(
            key: const ValueKey('card-remove-no'),
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(say(ctx, en: 'Cancel', ar: 'إلغاء')),
          ),
          TextButton(
            key: const ValueKey('card-remove-yes'),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(say(ctx, en: 'Remove', ar: 'إزالة')),
          ),
        ],
      ),
    );
    if (yes != true) return;
    await CardStore.remove(card.id);
    await _reload();
  }

  void _apply() {
    final chosen = _cards.where((c) => c.isDefault).toList();
    if (chosen.isNotEmpty) {
      AppFeedback.success(
        context,
        say(context, en: 'Card ending ${chosen.first.last4} will be used at Checkout', ar: 'سيُستخدم الكارت المنتهي بـ ${chosen.first.last4} عند الدفع'),
      );
    }
    Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary500);
    Widget badge(String text, {required bool on}) => Text(
      text,
      style: AppText.b3Medium.copyWith(color: on ? themed(AppColors.successGreen) : grey),
    );
    Widget heading(String text) => Padding(
      padding: const EdgeInsets.only(bottom: 12, top: 4),
      child: Text(text, style: AppText.b1Semibold.copyWith(color: ink)),
    );
    return AccountPage(
      title: say(context, en: 'Payment Method', ar: 'طريقة الدفع'),
      children: [
        heading(say(context, en: 'Saved Cards', ar: 'البطاقات المحفوظة')),
        if (_cards.isEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Text(
              say(context, en: 'No saved cards yet', ar: 'لا توجد بطاقات محفوظة بعد'),
              key: const ValueKey('payment-no-cards'),
              style: AppText.b2Regular.copyWith(color: grey),
            ),
          ),
        for (final card in _cards) _CardRow(card: card, onTap: () => _choose(card), onRemove: () => _remove(card)),
        GestureDetector(
          key: const ValueKey('payment-add-card'),
          behavior: HitTestBehavior.opaque,
          onTap: _addNew,
          child: Container(
            height: 52,
            margin: const EdgeInsets.only(bottom: 24),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppRadii.lg),
              border: Border.all(color: themed(AppColors.primary200)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.add_rounded, size: 22, color: ink),
                const SizedBox(width: 8),
                Text(say(context, en: 'Add New Card', ar: 'إضافة بطاقة جديدة'), style: AppText.b2Medium.copyWith(color: ink)),
              ],
            ),
          ),
        ),
        heading(say(context, en: 'Other ways to pay', ar: 'طرق دفع أخرى')),
        ActionRow(
          key: const ValueKey('payment-cash'),
          icon: Icons.payments_outlined,
          title: say(context, en: 'Cash', ar: 'نقداً'),
          subtitle: say(context, en: 'Pay the courier when your order arrives', ar: 'ادفع للمندوب عند وصول طلبك'),
          trailing: badge(say(context, en: 'Available', ar: 'متاح'), on: true),
        ),
        ActionRow(
          key: const ValueKey('payment-pay'),
          icon: Icons.phone_iphone_rounded,
          title: 'Pay',
          subtitle: say(context, en: 'Pay with your phone wallet', ar: 'ادفع من محفظة هاتفك'),
          trailing: badge(say(context, en: 'Coming soon', ar: 'قريباً'), on: false),
        ),
        const SizedBox(height: 12),
        GestureDetector(
          key: const ValueKey('payment-apply'),
          behavior: HitTestBehavior.opaque,
          onTap: _apply,
          child: Container(
            height: 52,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(AppRadii.lg)),
            child: Text(say(context, en: 'Apply', ar: 'تطبيق'), style: AppText.b2Medium.copyWith(color: const Color(0xFFFFFFFF))),
          ),
        ),
      ],
    );
  }
}

/// One saved card: brand, masked number, a "Default" tag, the radio and a remove button.
class _CardRow extends StatelessWidget {
  const _CardRow({required this.card, required this.onTap, required this.onRemove});

  final SavedCard card;
  final VoidCallback onTap;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary500);
    return GestureDetector(
      key: ValueKey('card-row-${card.id}'),
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(AppRadii.lg),
          border: Border.all(color: card.isDefault ? ink : themed(AppColors.primary100)),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 64,
              child: Text(
                card.brand,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, fontStyle: FontStyle.italic, color: ink),
              ),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '**** ${card.last4}',
                    textDirection: TextDirection.ltr,
                    style: AppText.b2Medium.copyWith(color: ink),
                  ),
                  if (card.isDefault)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(say(context, en: 'Default', ar: 'الافتراضية'), style: AppText.b3Regular.copyWith(color: grey)),
                    ),
                ],
              ),
            ),
            GestureDetector(
              key: ValueKey('card-remove-${card.id}'),
              behavior: HitTestBehavior.opaque,
              onTap: onRemove,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: Icon(Icons.delete_outline_rounded, size: 22, color: grey),
              ),
            ),
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: card.isDefault ? ink : themed(AppColors.primary200), width: card.isDefault ? 6 : 1.5),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
