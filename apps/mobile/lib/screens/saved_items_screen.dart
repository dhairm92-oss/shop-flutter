import 'package:flutter/material.dart';

import '../core/animated_tab_bar.dart';
import '../core/app_routes.dart';
import '../core/navigation.dart';
import '../core/removed_feedback.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/saved_items_empty_view.dart';
import '../design/screens/saved_items_view.dart';
import '../services/api_client.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The SavedItems screen. Its look comes from Figma (SavedItemsView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
///
/// It shows the real favourites of this device (never the Figma sample products): nothing while
/// they load, the cards once they arrive, and SavedItemsEmptyView when there are none.
class SavedItemsScreen extends StatefulWidget {
  const SavedItemsScreen({super.key, this.apiClient});

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<SavedItemsScreen> createState() => _SavedItemsScreenState();
}

class _SavedItemsScreenState extends State<SavedItemsScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  /// The favourites; null while they load.
  List<StoreItem>? _items;
  final Set<String> _removing = <String>{};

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
      final entries = await _api.listStoreFavorites();
      if (!mounted) return;
      setState(() {
        _items = entries
            .map(StoreItem.fromJson)
            .where((item) => item.id.isNotEmpty)
            .toList();
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _items = const <StoreItem>[]);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  Future<void> _remove(StoreItem item) async {
    if (_removing.contains(item.id)) return;
    _removing.add(item.id);
    try {
      await _api.toggleStoreFavorite(item.id);
      if (!mounted) return;
      setState(() {
        _items = (_items ?? const <StoreItem>[])
            .where((entry) => entry.id != item.id)
            .toList();
      });
      showRemoved(
        context,
        say(
          context,
          en: 'Removed from saved items',
          ar: 'تمت الإزالة من المحفوظات',
        ),
      );
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      _removing.remove(item.id);
    }
  }

  void _openDetails(StoreItem item) {
    Navigator.of(
      context,
    ).pushNamed(DesignRoutes.productDetails, arguments: item.id)
    // the heart may have changed on the details screen
    .then((_) {
      if (mounted) _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    if (items != null && items.isEmpty) {
      return SavedItemsEmptyView(
        key: const ValueKey('saved-items-empty'),
        savedItemsText: say(context, en: 'Saved Items', ar: 'المحفوظات'),
        noSavedItemsText: say(
          context,
          en: 'No Saved Items!',
          ar: 'لا توجد محفوظات!',
        ),
        youDonTText: say(
          context,
          en: 'You don’t have any saved items. Go to home and add some.',
          ar: 'ليس لديك أي محفوظات. اذهب للرئيسية وأضف بعضها.',
        ),
        onBack: () => openSavedItemsBack(context),
        onHome: () => openHome(context),
        onSearch: () => openSearch(context),
        onCart: () => openCart(context),
        onAccount: () => openAccount(context),
        onBell: () => openNotifications(context),
        bottomBar: AnimatedTabBar(
          selected: AppTab.saved,
          onTap: (tab) => openSavedItemsTab(context, tab),
        ),
      );
    }
    final shown = items ?? const <StoreItem>[];
    return SavedItemsView(
      savedItemsText: say(context, en: 'Saved Items', ar: 'المحفوظات'),
      // an empty list (not null) while loading, so the Figma sample cards never show
      saveds: [
        for (final item in shown)
          SavedItemsSavedItem(
            image: _api.resolveImageUrl(item.image),
            title: item.regularFitSlogan,
            price: item.price,
          ),
      ],
      savedsHearts: {for (var i = 0; i < shown.length; i++) i},
      onSavedsTap: (index) {
        if (index >= 0 && index < shown.length) _openDetails(shown[index]);
      },
      onSavedsAction: (index, action) {
        if (action == 'heart' && index >= 0 && index < shown.length) {
          _remove(shown[index]);
        }
      },
      onBack: () => openSavedItemsBack(context),
      onHome: () => openHome(context),
      onSearch: () => openSearch(context),
      onCart: () => openCart(context),
      onAccount: () => openAccount(context),
      onBell: () => openNotifications(context),
      bottomBar: AnimatedTabBar(
        selected: AppTab.saved,
        onTap: (tab) => openSavedItemsTab(context, tab),
      ),
    );
  }
}

/// Back from Saved Items: the previous screen, or Home when there is none.
void openSavedItemsBack(BuildContext context) {
  goBack(context, fallback: DesignRoutes.homepage);
}

/// The Home tab: back to the Homepage as the only screen.
void openHome(BuildContext context) {
  Navigator.of(
    context,
  ).pushNamedAndRemoveUntil(DesignRoutes.homepage, (route) => false);
}

/// A tab of the bottom bar, from the Saved Items screens: Home and Search open their screens,
/// Saved is where we are.
void openSavedItemsTab(BuildContext context, AppTab tab) {
  switch (tab) {
    case AppTab.home:
      openHome(context);
    case AppTab.search:
      openSearch(context);
    case AppTab.saved:
      break;
    case AppTab.cart:
      openCart(context);
    case AppTab.account:
      openAccount(context);
  }
}

/// The Cart tab opens the My Cart screen on top of this one.
void openCart(BuildContext context) {
  Navigator.of(context).pushNamed(DesignRoutes.myCart);
}

/// The Account tab opens the Account screen on top of this one.
void openAccount(BuildContext context) {
  Navigator.of(context).pushNamed(AppRoutes.account);
}

/// The bell opens the Notifications screen on top of this one.
void openNotifications(BuildContext context) {
  Navigator.of(context).pushNamed(DesignRoutes.notifications);
}

/// The Search tab opens the Search screen on top of this one.
void openSearch(BuildContext context) {
  Navigator.of(context).pushNamed(DesignRoutes.search);
}

/// Screens that are not built yet (Cart, Account, Notifications) say so.
void comingSoon(BuildContext context) {
  AppFeedback.info(context, say(context, en: 'Coming soon', ar: 'قريباً'));
}
