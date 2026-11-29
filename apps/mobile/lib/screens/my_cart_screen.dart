import 'package:flutter/material.dart';

import '../core/animated_tab_bar.dart';
import '../core/navigation.dart';
import '../core/removed_feedback.dart';
import '../core/store_filters.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/my_cart_view.dart';
import '../services/api_client.dart';
import 'checkout_screen.dart';
import 'saved_items_screen.dart' show openAccount, openHome, openNotifications, openSearch;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The MyCart screen. Its look comes from Figma (MyCartView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
///
/// It shows the real cart of this device (never the Figma sample products): no cards while it
/// loads, the cards with the totals once it arrives, and the empty design when the cart is empty.
class MyCartScreen extends StatefulWidget {
  const MyCartScreen({super.key, this.apiClient});

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<MyCartScreen> createState() => _MyCartScreenState();
}

class _MyCartScreenState extends State<MyCartScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  /// The cart; null while it loads.
  StoreCart? _cart;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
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

  /// Runs one cart change at a time (a second tap while one is running is ignored).
  Future<void> _change(Future<StoreCart> Function() call, {String? removedMessage}) async {
    if (_busy) return;
    _busy = true;
    try {
      final cart = await call();
      if (!mounted) return;
      setState(() => _cart = cart);
      if (removedMessage != null) showRemoved(context, removedMessage);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      _busy = false;
    }
  }

  void _onCardAction(int index, String action) {
    final lines = _cart?.items ?? const <StoreCartLine>[];
    if (index < 0 || index >= lines.length) return;
    final line = lines[index];
    switch (action) {
      case 'plus':
        if (line.quantity >= 99) return;
        _change(() => _api.setStoreCartQuantity(line.id, line.quantity + 1));
      case 'minus':
        // one piece is the least: removing the line is the trash can's job
        if (line.quantity <= 1) return;
        _change(() => _api.setStoreCartQuantity(line.id, line.quantity - 1));
      case 'trash':
        _change(
          () => _api.removeFromStoreCart(line.id),
          removedMessage: say(
            context,
            en: 'Removed from cart',
            ar: 'تمت الإزالة من السلة',
          ),
        );
    }
  }

  void _openDetails(int index) {
    final lines = _cart?.items ?? const <StoreCartLine>[];
    if (index < 0 || index >= lines.length) return;
    Navigator.of(
      context,
    ).pushNamed(DesignRoutes.productDetails, arguments: lines[index].itemId);
  }

  /// Go To Checkout: the cart is paid on the Checkout screen, and the cart reloads when it closes.
  void _openCheckout() {
    Navigator.of(context)
        .push(
          MaterialPageRoute<void>(builder: (_) => CheckoutScreen(apiClient: _api)),
        )
        .then((_) {
          if (mounted) _load();
        });
  }

  /// A tab of the bottom bar: Cart is where we are.
  void _onTab(AppTab tab) {
    switch (tab) {
      case AppTab.home:
        openHome(context);
      case AppTab.search:
        openSearch(context);
      case AppTab.saved:
        Navigator.of(context).pushNamed(DesignRoutes.savedItems);
      case AppTab.cart:
        break;
      case AppTab.account:
        openAccount(context);
    }
  }

  static String _money(double value) => StoreFilters.formatPrice(value);

  @override
  Widget build(BuildContext context) {
    final cart = _cart;
    final bar = AnimatedTabBar(selected: AppTab.cart, onTap: _onTab);
    void back() => goBack(context, fallback: DesignRoutes.homepage);
    final title = say(context, en: 'My Cart', ar: 'سلتي');

    if (cart != null && cart.items.isEmpty) {
      return MyCartView(
        key: const ValueKey('my-cart-empty'),
        state: MyCartState.empty,
        myCartText: title,
        onBack: back,
        onBell: () => openNotifications(context),
        onHome: () => openHome(context),
        onSearch: () => openSearch(context),
        onSaved: () => Navigator.of(context).pushNamed(DesignRoutes.savedItems),
        onAccount: () => openAccount(context),
        bottomBar: bar,
      );
    }

    final lines = cart?.items ?? const <StoreCartLine>[];
    return MyCartView(
      myCartText: title,
      // an empty list (not null) while loading, so the Figma sample cards never show
      myCarts: [
        for (final line in lines)
          MyCartMyCartItem(
            image: _api.resolveImageUrl(line.image),
            title: line.title,
            subtitle: line.size.isEmpty ? '' : 'Size ${line.size}',
            price: line.price,
            rating: '${line.quantity}',
          ),
      ],
      onMyCartsTap: _openDetails,
      onMyCartsAction: _onCardAction,
      priceText: _money(cart?.subtotal ?? 0),
      priceText2: '\$ ${(cart?.vat ?? 0).toStringAsFixed(2)}',
      priceText3: _money(cart?.shippingFee ?? 0),
      priceText4: _money(cart?.total ?? 0),
      onBack: back,
      onBell: () => openNotifications(context),
      onHome: () => openHome(context),
      onSearch: () => openSearch(context),
      onSaved: () => Navigator.of(context).pushNamed(DesignRoutes.savedItems),
      onAccount: () => openAccount(context),
      onGoToCheckout: _openCheckout,
      bottomBar: bar,
    );
  }
}
