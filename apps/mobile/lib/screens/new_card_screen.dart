import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/account_routes.dart';
import '../design/feedback.dart';
import '../design/theme.dart';
import '../services/card_store.dart';
import 'account_page.dart';

/// New Card: add a debit or credit card. The number is checked (length and the Luhn check), the expiry must
/// be in the future and the security code must match the card. Only the brand, the last 4 digits and the
/// expiry are saved: the full number and the code are dropped as soon as the card is added.
class NewCardScreen extends StatefulWidget {
  const NewCardScreen({super.key});

  static const String route = AccountRoutes.newCard;

  @override
  State<NewCardScreen> createState() => _NewCardScreenState();
}

class _NewCardScreenState extends State<NewCardScreen> {
  final TextEditingController _number = TextEditingController();
  final TextEditingController _expiry = TextEditingController();
  final TextEditingController _cvc = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _number.dispose();
    _expiry.dispose();
    _cvc.dispose();
    super.dispose();
  }

  String get _brand => CardRules.brandOf(_number.text);
  bool get _numberOk => CardRules.numberOk(_number.text);
  bool get _expiryOk => CardRules.expiryOk(_expiry.text);
  bool get _cvcOk => CardRules.cvcOk(_cvc.text, _brand);
  bool get _valid => _numberOk && _expiryOk && _cvcOk;

  String? _numberError(BuildContext context) {
    final n = CardRules.digits(_number.text).length;
    if (n >= 15 && !_numberOk) {
      return say(context, en: 'This card number is not valid', ar: 'رقم البطاقة غير صحيح');
    }
    return null;
  }

  String? _expiryError(BuildContext context) {
    if (_expiry.text.length == 5 && !_expiryOk) {
      return say(context, en: 'Check the expiry date', ar: 'تحقق من تاريخ الانتهاء');
    }
    return null;
  }

  Future<void> _add() async {
    if (!_valid || _saving) return;
    setState(() => _saving = true);
    final digits = CardRules.digits(_number.text);
    final added = await CardStore.add(
      brand: _brand,
      last4: digits.substring(digits.length - 4),
      expiry: _expiry.text.trim(),
    );
    if (!mounted) return;
    setState(() => _saving = false);
    if (!added) {
      AppFeedback.error(context, say(context, en: 'This card is already saved', ar: 'هذه البطاقة محفوظة مسبقاً'));
      return;
    }
    // the number and the code are not kept anywhere
    _number.clear();
    _cvc.clear();
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => const _CardAddedDialog(),
    );
    if (!mounted) return;
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final numberError = _numberError(context);
    final expiryError = _expiryError(context);
    return AccountPage(
      title: say(context, en: 'New Card', ar: 'بطاقة جديدة'),
      footer: GestureDetector(
        key: const ValueKey('card-add'),
        behavior: HitTestBehavior.opaque,
        onTap: _valid ? _add : null,
        child: Container(
          height: 52,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: _valid ? ink : themed(AppColors.primary200),
            borderRadius: BorderRadius.circular(AppRadii.lg),
          ),
          child: Text(say(context, en: 'Add Card', ar: 'إضافة البطاقة'), style: AppText.b2Medium.copyWith(color: const Color(0xFFFFFFFF))),
        ),
      ),
      children: [
        Text(say(context, en: 'Add Debit or Credit Card', ar: 'أضف بطاقة خصم أو ائتمان'), style: AppText.b1Semibold.copyWith(color: ink)),
        const SizedBox(height: 20),
        _label(context, say(context, en: 'Card number', ar: 'رقم البطاقة')),
        _field(
          context,
          key: const ValueKey('card-number'),
          controller: _number,
          hint: say(context, en: 'Enter your card number', ar: 'أدخل رقم بطاقتك'),
          formatter: _CardNumberFormatter(),
          error: numberError,
          suffix: _number.text.isEmpty
              ? null
              : Padding(
                  padding: const EdgeInsetsDirectional.only(end: 14),
                  child: Text(_brand, style: AppText.b3Medium.copyWith(color: themed(AppColors.primary500))),
                ),
        ),
        const SizedBox(height: 20),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _label(context, say(context, en: 'Expiry Date', ar: 'تاريخ الانتهاء')),
                  _field(context, key: const ValueKey('card-expiry'), controller: _expiry, hint: 'MM/YY', formatter: _ExpiryFormatter(), error: expiryError),
                ],
              ),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _label(context, say(context, en: 'Security Code', ar: 'رمز الأمان')),
                  _field(context, key: const ValueKey('card-cvc'), controller: _cvc, hint: 'CVC', formatter: LengthLimitingTextInputFormatter(4), obscure: true),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Icon(Icons.lock_outline_rounded, size: 16, color: themed(AppColors.primary500)),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                say(
                  context,
                  en: 'Only the last 4 digits are saved on this phone. Your full number and code are never stored.',
                  ar: 'يُحفظ آخر 4 أرقام فقط على هذا الهاتف. لا يُخزَّن رقمك الكامل ولا الرمز.',
                ),
                style: AppText.b3Regular.copyWith(color: themed(AppColors.primary500)),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _label(BuildContext context, String text) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(text, style: AppText.b2Medium.copyWith(color: themed(AppColors.primary900))),
  );

  Widget _field(
    BuildContext context, {
    required Key key,
    required TextEditingController controller,
    required String hint,
    required TextInputFormatter formatter,
    String? error,
    bool obscure = false,
    Widget? suffix,
  }) {
    final red = themed(AppColors.errorRed);
    OutlineInputBorder border(Color c) =>
        OutlineInputBorder(borderRadius: BorderRadius.circular(AppRadii.lg), borderSide: BorderSide(color: c));
    return TextField(
      key: key,
      controller: controller,
      keyboardType: TextInputType.number,
      obscureText: obscure,
      inputFormatters: [formatter],
      textDirection: TextDirection.ltr,
      onChanged: (_) => setState(() {}),
      style: AppText.b2Regular.copyWith(color: themed(AppColors.primary900)),
      decoration: InputDecoration(
        hintText: hint,
        hintStyle: AppText.b2Regular.copyWith(color: themed(AppColors.primary200)),
        errorText: error,
        errorStyle: AppText.b3Regular.copyWith(color: red),
        suffixIcon: suffix,
        suffixIconConstraints: const BoxConstraints(minHeight: 0, minWidth: 0),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        enabledBorder: border(error == null ? themed(AppColors.primary100) : red),
        focusedBorder: border(error == null ? themed(AppColors.primary900) : red),
        errorBorder: border(red),
        focusedErrorBorder: border(red),
      ),
    );
  }
}

/// "4242424242424242" -> "4242 4242 4242 4242" (digits only, 19 at most).
class _CardNumberFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    var d = CardRules.digits(newValue.text);
    if (d.length > 19) d = d.substring(0, 19);
    final b = StringBuffer();
    for (var i = 0; i < d.length; i++) {
      if (i > 0 && i % 4 == 0) b.write(' ');
      b.write(d[i]);
    }
    final text = b.toString();
    return TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
  }
}

/// "0727" -> "07/27".
class _ExpiryFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    var d = CardRules.digits(newValue.text);
    if (d.length > 4) d = d.substring(0, 4);
    final text = d.length > 2 ? '${d.substring(0, 2)}/${d.substring(2)}' : d;
    return TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
  }
}

/// "Congratulations! Your new card has been added." with a Thanks button.
class _CardAddedDialog extends StatelessWidget {
  const _CardAddedDialog();

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    return Dialog(
      key: const ValueKey('card-added-dialog'),
      backgroundColor: themed(AppColors.primary0),
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.check_circle_rounded, size: 64, color: themed(AppColors.successGreen)),
            const SizedBox(height: 16),
            Text(say(context, en: 'Congratulations!', ar: 'تهانينا!'), style: AppText.h4Semibold.copyWith(color: ink)),
            const SizedBox(height: 8),
            Text(
              say(context, en: 'Your new card has been added.', ar: 'تمت إضافة بطاقتك الجديدة.'),
              textAlign: TextAlign.center,
              style: AppText.b2Regular.copyWith(color: themed(AppColors.primary500)),
            ),
            const SizedBox(height: 24),
            GestureDetector(
              key: const ValueKey('card-added-thanks'),
              behavior: HitTestBehavior.opaque,
              onTap: () => Navigator.of(context).pop(),
              child: Container(
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(AppRadii.lg)),
                child: Text(say(context, en: 'Thanks', ar: 'شكراً'), style: AppText.b2Medium.copyWith(color: const Color(0xFFFFFFFF))),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
