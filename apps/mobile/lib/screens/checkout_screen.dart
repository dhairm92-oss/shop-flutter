import 'package:flutter/material.dart';
import 'account_backdrop.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/account_routes.dart';
import '../core/navigation.dart';
import '../core/store_filters.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import '../services/card_store.dart';
import 'address_screen.dart';
import 'saved_items_screen.dart' show openNotifications;
import 'track_order_screen.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The Checkout screen: the delivery address, the payment method, the order summary of the
/// real cart and "Place Order". Built by hand (the Figma sync of this frame is not usable yet):
/// it is drawn on the same 390 x 844 canvas as the generated screens (scaled down on narrower
/// phones), with the positions, colours, fonts and corners measured from the Figma frame.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key, this.apiClient});

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  final TextEditingController _promo = TextEditingController();

  /// The cart being paid; null while it loads.
  StoreCart? _cart;

  /// The delivery address: the default one at first, then the one chosen with Change.
  StoreAddress? _address;
  bool _addressesLoaded = false;
  String _method = 'card';

  /// The default saved card (null when none is saved yet).
  SavedCard? _savedCard;
  bool _placing = false;

  /// The order once it is placed (the success card shows then).
  StoreOrder? _placed;

  @override
  void initState() {
    super.initState();
    _load();
    _loadCard();
  }

  Future<void> _loadCard() async {
    final card = await CardStore.defaultCard();
    if (!mounted) return;
    setState(() => _savedCard = card);
  }

  Future<void> _openCards() async {
    await Navigator.of(context).pushNamed(AccountRoutes.paymentMethods);
    if (!mounted) return;
    await _loadCard();
  }

  @override
  void dispose() {
    _promo.dispose();
    super.dispose();
  }

  String _messageOf(Object error) {
    if (error is ApiException) {
      if (error.isNetworkError) {
        return say(
          context,
          en: 'No internet connection. Please try again.',
          ar: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
        );
      }
      return error.message;
    }
    return say(
      context,
      en: 'Something went wrong. Please try again.',
      ar: 'حدث خطأ ما. حاول مرة أخرى.',
    );
  }

  Future<void> _load() async {
    _loadAddress();
    try {
      final cart = await _api.getStoreCart();
      if (!mounted) return;
      setState(() => _cart = cart);
    } catch (error) {
      if (!mounted) return;
      setState(() => _cart = const StoreCart());
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// The default saved address (the first one the server sends).
  Future<void> _loadAddress() async {
    try {
      final list = await _api.listStoreAddresses();
      if (!mounted) return;
      setState(() {
        _address = list.isEmpty ? null : list.first;
        _addressesLoaded = true;
      });
    } catch (_) {
      // Without addresses the order simply asks for one.
      if (mounted) setState(() => _addressesLoaded = true);
    }
  }

  /// Change: choose another saved address (or add one) on the Address screen.
  Future<void> _changeAddress() async {
    final chosen = await Navigator.of(context).push<StoreAddress>(
      MaterialPageRoute<StoreAddress>(
        builder: (_) =>
            AddressScreen(apiClient: _api, pick: true, selectedId: _address?.id),
      ),
    );
    if (!mounted) return;
    if (chosen != null) {
      setState(() => _address = chosen);
    } else {
      await _loadAddress();
    }
  }

  Future<void> _placeOrder() async {
    final cart = _cart;
    if (_placing || cart == null || cart.items.isEmpty) return;
    final address = _address;
    if (address == null) {
      AppFeedback.info(
        context,
        say(
          context,
          en: 'Add a delivery address first',
          ar: 'أضف عنوان توصيل أولاً',
        ),
      );
      _changeAddress();
      return;
    }
    setState(() => _placing = true);
    try {
      final order = await _api.placeStoreOrder(_method, address: address.summary);
      if (!mounted) return;
      setState(() => _placed = order);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      if (mounted) setState(() => _placing = false);
    }
  }

  void _goHome() {
    Navigator.of(
      context,
    ).pushNamedAndRemoveUntil(DesignRoutes.homepage, (route) => false);
  }

  static String _money(double value) => StoreFilters.formatPrice(value);

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final cart = _cart;
    final canOrder = !_placing && cart != null && cart.items.isNotEmpty;
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: Stack(fit: StackFit.expand, children: [const Positioned.fill(child: AccountBackdrop()), SafeArea(
        child: LayoutBuilder(
          builder: (context, box) {
            // drawn at the design size (390 x 844) and scaled down on narrower phones
            final scale = box.maxWidth < 390.0 ? box.maxWidth / 390.0 : 1.0;
            return SingleChildScrollView(
              child: Center(
                child: SizedBox(
                  width: 390.0 * scale,
                  height: 844.0 * scale,
                  child: FittedBox(
                    fit: BoxFit.contain,
                    alignment: Alignment.topLeft,
                    child: Directionality(
                      textDirection: Directionality.of(context),
                      child: SizedBox(
                        width: 390.0,
                        height: 844.0,
                        child: Stack(
                          clipBehavior: Clip.hardEdge,
                          children: [
                            ..._content(context, cart, canOrder),
                            if (_placed != null) _successOverlay(context),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      )]),
    );
  }

  Widget _text(
    double left,
    double top,
    double width,
    String text,
    TextStyle style, {
    TextAlign align = TextAlign.start,
    Key? key,
  }) {
    return PositionedDirectional(
      start: left,
      top: top,
      width: width,
      child: Text(
        text,
        key: key,
        textAlign: align,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: style,
      ),
    );
  }

  Widget _line(double top) => PositionedDirectional(
    start: 24,
    top: top,
    width: 342,
    height: 1,
    child: Container(color: themed(AppColors.primary100)),
  );

  List<Widget> _content(BuildContext context, StoreCart? cart, bool canOrder) {
    final c = cart ?? const StoreCart();
    final ink = themed(AppColors.primary900);
    final soft = themed(AppColors.primary400);
    // without a card row (Cash and Pay have none) everything under it moves up
    final showCard = _method == 'card';
    final up = showCard ? 0.0 : -68.0;
    final address = _address;

    TextStyle label() => AppText.b2Regular.copyWith(color: soft, height: 1.43);
    TextStyle value() => AppText.b2Semibold.copyWith(color: ink, height: 1.43);

    return [
      // header
      PositionedDirectional(
        start: 24,
        top: 61,
        width: 24,
        height: 24,
        child: GestureDetector(
          key: const ValueKey('checkout-back'),
          behavior: HitTestBehavior.opaque,
          onTap: () => goBack(context, fallback: DesignRoutes.myCart),
          child: SvgPicture.asset(
            'assets/figma/mycart-arrow-6b1480.svg',
            matchTextDirection: true,
            fit: BoxFit.contain,
          ),
        ),
      ),
      PositionedDirectional(
        start: 0,
        top: 59,
        width: 390,
        child: IgnorePointer(
          child: Text(
            say(context, en: 'Checkout', ar: 'إتمام الشراء'),
            textAlign: TextAlign.center,
            maxLines: 1,
            style: AppText.h3Semibold.copyWith(color: ink, height: 1.21),
          ),
        ),
      ),
      PositionedDirectional(
        start: 341,
        top: 61,
        width: 24,
        height: 24,
        child: GestureDetector(
          key: const ValueKey('checkout-bell'),
          behavior: HitTestBehavior.opaque,
          onTap: () => openNotifications(context),
          child: SvgPicture.asset(
            'assets/figma/mycart-bell-84b013.svg',
            fit: BoxFit.contain,
          ),
        ),
      ),
      _line(110),

      // delivery address
      _text(
        24,
        132,
        250,
        say(context, en: 'Delivery Address', ar: 'عنوان التوصيل'),
        AppText.b1Semibold.copyWith(color: ink, height: 1.38),
      ),
      PositionedDirectional(
        start: 290,
        top: 130,
        width: 76,
        height: 26,
        child: GestureDetector(
          key: const ValueKey('checkout-change'),
          behavior: HitTestBehavior.opaque,
          onTap: _changeAddress,
          child: Align(
            alignment: AlignmentDirectional.centerEnd,
            child: Text(
              say(context, en: 'Change', ar: 'تغيير'),
              maxLines: 1,
              style: AppText.b3Medium.copyWith(
                color: ink,
                decoration: TextDecoration.underline,
                decorationColor: ink,
              ),
            ),
          ),
        ),
      ),
      PositionedDirectional(
        start: 24,
        top: 171,
        width: 20,
        height: 20,
        child: Icon(Icons.location_on_outlined, size: 20, color: soft),
      ),
      if (address == null)
        _text(
          56,
          178,
          310,
          _addressesLoaded
              ? say(
                  context,
                  en: 'No delivery address saved yet',
                  ar: 'لا يوجد عنوان توصيل محفوظ بعد',
                )
              : '',
          AppText.b3Regular.copyWith(color: soft),
        )
      else ...[
        _text(
          56,
          170,
          310,
          address.title,
          AppText.b2Semibold.copyWith(color: ink, height: 1.43),
          key: const ValueKey('checkout-address'),
        ),
        _text(
          56,
          195,
          310,
          address.fullAddress,
          AppText.b3Regular.copyWith(color: soft),
        ),
      ],
      _line(233),

      // payment method
      _text(
        24,
        254,
        250,
        say(context, en: 'Payment Method', ar: 'طريقة الدفع'),
        AppText.b1Semibold.copyWith(color: ink, height: 1.38),
      ),
      _methodChip(
        24,
        'card',
        say(context, en: 'Card', ar: 'بطاقة'),
        Icons.credit_card_rounded,
      ),
      _methodChip(
        140.67,
        'cash',
        say(context, en: 'Cash', ar: 'نقداً'),
        Icons.payments_outlined,
      ),
      _methodChip(257.33, 'pay', 'Pay', Icons.apple),
      if (showCard) _cardRow(context),
      _line(416 + up),

      // order summary
      _text(
        24,
        436 + up,
        250,
        say(context, en: 'Order Summary', ar: 'ملخص الطلب'),
        AppText.b1Semibold.copyWith(color: ink, height: 1.38),
      ),
      _summaryRow(
        474 + up,
        say(context, en: 'Sub-total', ar: 'المجموع الفرعي'),
        _money(c.subtotal),
        label(),
        value(),
      ),
      _summaryRow(
        512 + up,
        say(context, en: 'VAT (%)', ar: 'الضريبة (%)'),
        '\$ ${c.vat.toStringAsFixed(2)}',
        label(),
        value(),
      ),
      _summaryRow(
        550 + up,
        say(context, en: 'Shipping fee', ar: 'رسوم الشحن'),
        _money(c.shippingFee),
        label(),
        value(),
      ),
      _line(587 + up),
      _summaryRow(
        605 + up,
        say(context, en: 'Total', ar: 'الإجمالي'),
        _money(c.total),
        AppText.b2Regular.copyWith(color: ink, height: 1.43),
        value(),
      ),

      // promo code
      PositionedDirectional(
        start: 24,
        top: 642 + up,
        width: 248,
        height: 50,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadii.lg),
            border: Border.all(color: themed(AppColors.primary100)),
          ),
          child: Row(
            children: [
              Icon(Icons.sell_outlined, size: 22, color: soft),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  key: const ValueKey('promo-field'),
                  controller: _promo,
                  style: AppText.b2Regular.copyWith(color: ink),
                  decoration: InputDecoration(
                    isDense: true,
                    border: InputBorder.none,
                    hintText: say(
                      context,
                      en: 'Enter promo code',
                      ar: 'أدخل كود الخصم',
                    ),
                    hintStyle: AppText.b2Regular.copyWith(color: soft),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      PositionedDirectional(
        start: 281,
        top: 642 + up,
        width: 85,
        height: 50,
        child: GestureDetector(
          key: const ValueKey('promo-add'),
          behavior: HitTestBehavior.opaque,
          onTap: () => AppFeedback.info(
            context,
            say(
              context,
              en: 'Promo codes are coming soon',
              ar: 'أكواد الخصم قريباً',
            ),
          ),
          child: Container(
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: ink,
              borderRadius: BorderRadius.circular(AppRadii.lg),
            ),
            child: Text(
              say(context, en: 'Add', ar: 'إضافة'),
              style: AppText.b2Semibold.copyWith(
                color: themed(AppColors.primary0),
              ),
            ),
          ),
        ),
      ),

      // Place Order
      PositionedDirectional(
        start: 24,
        top: 760,
        width: 342,
        height: 54,
        child: GestureDetector(
          key: const ValueKey('place-order'),
          behavior: HitTestBehavior.opaque,
          onTap: canOrder ? _placeOrder : null,
          child: Opacity(
            opacity: canOrder ? 1 : 0.5,
            child: Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: ink,
                borderRadius: BorderRadius.circular(AppRadii.lg),
              ),
              child: Text(
                say(context, en: 'Place Order', ar: 'تأكيد الطلب'),
                style: AppText.b1Medium.copyWith(
                  color: themed(AppColors.primary0),
                ),
              ),
            ),
          ),
        ),
      ),
    ];
  }

  Widget _summaryRow(
    double top,
    String label,
    String value,
    TextStyle labelStyle,
    TextStyle valueStyle,
  ) {
    return PositionedDirectional(
      start: 24,
      top: top,
      width: 342,
      height: 22,
      child: Row(
        children: [
          Expanded(
            child: Text(label, maxLines: 1, style: labelStyle),
          ),
          Text(value, maxLines: 1, style: valueStyle),
        ],
      ),
    );
  }

  Widget _methodChip(double left, String id, String label, IconData icon) {
    final selected = _method == id;
    final color = themed(selected ? AppColors.primary0 : AppColors.primary900);
    return PositionedDirectional(
      start: left,
      top: 292,
      width: 108.67,
      height: 36,
      child: GestureDetector(
        key: ValueKey('method-$id'),
        behavior: HitTestBehavior.opaque,
        onTap: () => setState(() => _method = id),
        child: Container(
          decoration: BoxDecoration(
            color: selected ? themed(AppColors.primary900) : null,
            border: selected
                ? null
                : Border.all(color: themed(AppColors.primary100)),
            borderRadius: BorderRadius.circular(AppRadii.lg),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: id == 'pay' ? 20 : 22, color: color),
              const SizedBox(width: 6),
              Text(
                label,
                maxLines: 1,
                style: (id == 'pay' ? AppText.b1Medium : AppText.b2Medium)
                    .copyWith(color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// The row under the payment chips when Card is chosen: the default saved card, or "Add a card". A tap opens Payment Method.
  Widget _cardRow(BuildContext context) {
    final ink = themed(AppColors.primary900);
    return PositionedDirectional(
      start: 24,
      top: 344,
      width: 342,
      height: 51,
      child: GestureDetector(
        key: const ValueKey('card-row'),
        behavior: HitTestBehavior.opaque,
        onTap: _openCards,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadii.lg),
            border: Border.all(color: themed(AppColors.primary100)),
          ),
          child: Row(
            children: [
              Text(
                _savedCard?.brand ?? 'VISA',
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  fontStyle: FontStyle.italic,
                  letterSpacing: -0.5,
                  color: ink,
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Text(
                  _savedCard?.masked ?? say(context, en: 'Add a card', ar: 'أضف بطاقة'),
                  maxLines: 1,
                  style: AppText.b2Medium.copyWith(color: ink),
                ),
              ),
              Icon(Icons.edit_outlined, size: 22, color: ink),
            ],
          ),
        ),
      ),
    );
  }

  /// Track Your Order: the Track Order screen of the order just placed.
  void _trackOrder() {
    final order = _placed;
    if (order == null) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => TrackOrderScreen(order: order),
      ),
    );
  }

  Widget _successOverlay(BuildContext context) {
    final ink = themed(AppColors.primary900);
    return Positioned.fill(
      child: GestureDetector(
        key: const ValueKey('success-dim'),
        behavior: HitTestBehavior.opaque,
        onTap: _goHome,
        child: Container(
          color: themed(AppColors.surface),
          child: Stack(
            children: [
              PositionedDirectional(
                start: 24,
                top: 288,
                width: 342,
                child: GestureDetector(
                  // taps on the card itself do not close it
                  onTap: () {},
                  child: Container(
                    key: const ValueKey('success-card'),
                    padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
                    decoration: BoxDecoration(
                      color: themed(AppColors.primary0),
                      borderRadius: BorderRadius.circular(AppRadii.xl),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.check_circle_outline_rounded,
                          size: 64,
                          color: themed(AppColors.successGreen),
                        ),
                        const SizedBox(height: 16),
                        Text(
                          say(
                            context,
                            en: 'Congratulations!',
                            ar: 'تهانينا!',
                          ),
                          textAlign: TextAlign.center,
                          style: AppText.h4Semibold.copyWith(color: ink),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          say(
                            context,
                            en: 'Your order has been placed.',
                            ar: 'تم تأكيد طلبك.',
                          ),
                          textAlign: TextAlign.center,
                          style: AppText.b1Regular.copyWith(
                            color: themed(AppColors.primary500),
                          ),
                        ),
                        const SizedBox(height: 22),
                        GestureDetector(
                          key: const ValueKey('track-order'),
                          behavior: HitTestBehavior.opaque,
                          onTap: _trackOrder,
                          child: Container(
                            height: 54,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: ink,
                              borderRadius: BorderRadius.circular(AppRadii.lg),
                            ),
                            child: Text(
                              say(
                                context,
                                en: 'Track Your Order',
                                ar: 'تتبع طلبك',
                              ),
                              style: AppText.b1Medium.copyWith(
                                color: themed(AppColors.primary0),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
