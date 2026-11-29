import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/animated_tab_bar.dart';
import '../core/app_routes.dart';
import '../core/removed_feedback.dart';
import '../core/store_filters.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../design/screens/homepage_view.dart';
import 'filters_screen.dart';
import '../services/api_client.dart';

const String _deviceIdKey = 'device_id';

Future<String> _storedDeviceId() async {
  final prefs = await SharedPreferences.getInstance();
  final existing = prefs.getString(_deviceIdKey);
  if (existing != null && existing.isNotEmpty) {
    return existing;
  }
  final random = Random();
  final created =
      'dev-${DateTime.now().microsecondsSinceEpoch}-${random.nextInt(1 << 32)}';
  await prefs.setString(_deviceIdKey, created);
  return created;
}

/// The Homepage screen. Its look comes from Figma (HomepageView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
class HomepageScreen extends StatefulWidget {
  const HomepageScreen({super.key, this.apiClient});

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<HomepageScreen> createState() => _HomepageScreenState();
}

class _HomepageScreenState extends State<HomepageScreen> {
  late final ApiClient _api;
  final TextEditingController _search = TextEditingController();

  List<StoreItem>? _items;

  /// Products found on the internet for the text in the search field (shown after our own).
  List<WebProduct> _web = const <WebProduct>[];
  Timer? _webTimer;
  int _webRequest = 0;

  /// The pills after "All", in the order GET /api/categories returns them.
  List<CatalogCategory> _categories = const <CatalogCategory>[];
  Set<String> _favoriteIds = <String>{};
  int _selectedChip = 0;
  int _requestId = 0;
  StoreFilters _filters = StoreFilters.none;
  final Map<String, Set<String>> _sizeCache = <String, Set<String>>{};

  @override
  void initState() {
    super.initState();
    _api = widget.apiClient ?? ApiClient(deviceIdProvider: _storedDeviceId);
    _load();
    _loadFavorites();
    _loadCategories();
  }

  @override
  void dispose() {
    _webTimer?.cancel();
    _search.dispose();
    super.dispose();
  }

  String _messageOf(Object error) {
    return error is ApiException ? error.message : error.toString();
  }

  Future<void> _load() async {
    final request = ++_requestId;
    try {
      final items = await _api.listStoreItems(q: _search.text);
      if (!mounted || request != _requestId) return;
      setState(() => _items = items);
    } catch (error) {
      if (!mounted || request != _requestId) return;
      setState(() => _items = null);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// Waits for a pause in typing, then asks the internet for the same words.
  void _scheduleWeb() {
    _webTimer?.cancel();
    final text = _search.text.trim();
    if (text.length < 2) {
      _webRequest++;
      if (_web.isNotEmpty) setState(() => _web = const <WebProduct>[]);
      return;
    }
    _webTimer = Timer(const Duration(milliseconds: 700), _loadWeb);
  }

  Future<void> _loadWeb() async {
    final request = ++_webRequest;
    final text = _search.text.trim();
    final lang = Localizations.localeOf(context).languageCode;
    try {
      final found = await _api.searchWebProducts(text, lang: lang);
      if (!mounted || request != _webRequest) return;
      setState(() => _web = found.results);
    } catch (_) {
      // No internet or no search service: the shop's own products still show.
      if (!mounted || request != _webRequest) return;
      setState(() => _web = const <WebProduct>[]);
    }
  }

  /// The web products that belong under the selected pill (all of them under "All").
  List<WebProduct> _visibleWeb() {
    if (_web.isEmpty || _filters.isActive) return const <WebProduct>[];
    if (_selectedChip == 0 || _selectedChip > _categories.length) return _web;
    final category = _categories[_selectedChip - 1];
    final names = [category.slug, category.nameEn, category.nameAr].map((v) => v.trim().toLowerCase()).where((v) => v.isNotEmpty);
    return _web.where((w) {
      final key = w.category.toLowerCase();
      return key.isNotEmpty && names.any((n) => n == key || n.contains(key) || key.contains(n));
    }).toList();
  }

  /// A product from another shop: opens its page there.
  Future<void> _openWeb(WebProduct product) async {
    final uri = Uri.tryParse(product.url);
    if (product.url.isEmpty || uri == null || !uri.hasScheme) {
      AppFeedback.success(
        context,
        say(context, en: 'Sample result. Add a search key to see real shops.', ar: 'نتيجة تجريبية. أضف مفتاح البحث لتظهر المتاجر الحقيقية.'),
      );
      return;
    }
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      AppFeedback.error(context, say(context, en: 'Could not open the shop page', ar: 'تعذّر فتح صفحة المتجر'));
    }
  }

  Future<void> _loadCategories() async {
    try {
      final categories = await _api.listCategories();
      if (!mounted) return;
      setState(() {
        _categories = sortCategoriesLikeDesign(categories);
        if (_selectedChip > categories.length) _selectedChip = 0;
      });
    } catch (_) {
      // Without categories the Homepage still shows every product under "All".
    }
  }

  /// Pill labels in the Homepage's own language: the Figma design draws this
  /// screen in English, so index 0 is "All" and each category shows its
  /// English name (nameEn, or nameAr when the English name is empty),
  /// whatever language the phone uses.
  List<String> _chipLabels() {
    final arabic = Localizations.localeOf(context).languageCode == 'ar';
    return <String>[
      say(context, en: 'All', ar: 'الكل'),
      for (final category in _categories) category.label(arabic: arabic),
    ];
  }

  Future<void> _loadFavorites() async {
    try {
      final entries = await _api.listStoreFavorites();
      if (!mounted) return;
      setState(() {
        _favoriteIds = entries
            .map((entry) => (entry['itemId'] ?? entry['id'] ?? '').toString())
            .toSet();
      });
    } catch (_) {
      // Favourites are optional on first paint; the heart toggle reports errors.
    }
  }

  void _selectChip(int index) {
    if (index < 0 || index > _categories.length) return;
    setState(() => _selectedChip = index);
  }

  /// The loaded items narrowed to the selected category chip (index 0 shows everything).
  List<StoreItem>? _visibleItems() {
    final items = _items;
    if (items == null) return null;
    var visible = items;
    if (_selectedChip != 0 && _selectedChip <= _categories.length) {
      final category = _categories[_selectedChip - 1];
      visible = items.where((item) => category.matches(item.category)).toList();
    }
    if (!_filters.isActive) return visible;
    return _filters.apply(visible, sizesOf: (id) => _sizeCache[id] ?? const <String>{});
  }

  /// The filter button: opens the Filters sheet and applies what it returns.
  Future<void> _openFilters() async {
    final items = _items;
    if (items == null) {
      _load();
      return;
    }
    final result = await showFiltersSheet(
      context,
      api: _api,
      items: items,
      initial: _filters,
      sizeCache: _sizeCache,
    );
    if (!mounted || result == null) return;
    setState(() => _filters = result);
  }

  Future<void> _toggleFavorite(StoreItem item) async {
    try {
      await _api.toggleStoreFavorite(item.id);
      if (!mounted) return;
      final added = !_favoriteIds.contains(item.id);
      setState(() {
        _favoriteIds = {..._favoriteIds};
        if (added) {
          _favoriteIds.add(item.id);
        } else {
          _favoriteIds.remove(item.id);
        }
      });
      if (added) {
        AppFeedback.success(
          context,
          say(context, en: 'Added to favourites', ar: 'تمت الإضافة إلى المفضلة'),
        );
      } else {
        showRemoved(
          context,
          say(context, en: 'Removed from favourites', ar: 'تمت الإزالة من المفضلة'),
        );
      }
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    }
  }

  void _openDetails(StoreItem item) {
    Navigator.of(
      context,
    ).pushNamed(DesignRoutes.productDetails, arguments: item.id);
  }

  void _reset() {
    _search.clear();
    _webTimer?.cancel();
    _webRequest++;
    setState(() {
      _web = const <WebProduct>[];
      _selectedChip = 0;
      _filters = StoreFilters.none;
    });
    _load();
    _loadCategories();
  }

  void _openSearch() => Navigator.of(context).pushNamed(DesignRoutes.search);

  void _openSaved() {
    Navigator.of(context).pushNamed(DesignRoutes.savedItems).then((_) {
      // hearts may have changed on the Saved Items screen
      if (mounted) _loadFavorites();
    });
  }

  /// A tab of the bottom bar (after its motion).
  void _onTab(AppTab tab) {
    switch (tab) {
      case AppTab.home:
        _reset();
      case AppTab.search:
        _openSearch();
      case AppTab.saved:
        _openSaved();
      case AppTab.cart:
        _openCart();
      case AppTab.account:
        _openAccount();
    }
  }

  void _openCart() => Navigator.of(context).pushNamed(DesignRoutes.myCart);

  void _openNotifications() =>
      Navigator.of(context).pushNamed(DesignRoutes.notifications);

  void _openAccount() => Navigator.of(context).pushNamed(AppRoutes.account);

  /// The items as the Figma card shows them (an empty image = the design's picture).
  List<HomepageHomepageItem>? _cards(List<StoreItem>? items, List<WebProduct> web) => items == null
      ? null
      : [
          for (final item in items)
            HomepageHomepageItem(
              image: _api.resolveImageUrl(item.image),
              title: item.regularFitSlogan,
              price: item.price,
            ),
          // after our own products: the ones found on the internet, with the shop's name under the price
          for (final product in web)
            HomepageHomepageItem(
              image: product.image,
              title: product.title,
              price: product.store.isEmpty ? product.price : '${product.price} · ${product.store}',
            ),
        ];

  /// Indexes (within the visible list) of the items that are favourites.
  Set<int> _heartIndexes(List<StoreItem>? items) {
    if (items == null) return <int>{};
    return {
      for (var i = 0; i < items.length; i++)
        if (_favoriteIds.contains(items[i].id)) i,
    };
  }

  @override
  Widget build(BuildContext context) {
    final items = _visibleItems();
    final web = _visibleWeb();
    final showEmptyCategoryMessage = items != null && items.isEmpty && web.isEmpty;
    // the cards are the Figma cards (HomepageView draws one per item, in a grid that scrolls above the tab bar)
    return Stack(
      fit: StackFit.expand,
      children: [
        HomepageView(
          homepages: _cards(items, web),
          homepagesHearts: _heartIndexes(items),
          chipLabels: _chipLabels(),
          searchHint: say(context, en: 'Search for clothes...', ar: 'ابحث عن ملابس'),
          selectedChip: _selectedChip,
          onChipSelect: _selectChip,
          onHomepagesTap: (index) {
            if (items != null && index < items.length) {
              _openDetails(items[index]);
            } else if (items != null && index - items.length < web.length) {
              _openWeb(web[index - items.length]);
            }
          },
          onHomepagesAction: (index, action) {
            if (items != null && index < items.length && action == 'heart') {
              _toggleFavorite(items[index]);
            }
          },
          fieldController: _search,
          onFieldChange: (_) {
            _load();
            _scheduleWeb();
          },
          onSearch: _openSearch,
          bottomBar: AnimatedTabBar(selected: AppTab.home, onTap: _onTab),
          onHome: _reset,
          onSaved: _openSaved,
          onCart: _openCart,
          onAccount: _openAccount,
          onBell: _openNotifications,
          onDiscover: _reset,
          onButton24: _openFilters,
        ),
        if (_filters.isActive)
          PositionedDirectional(
            start: 313.0 + 40,
            top: 107.0 - 4,
            width: 12,
            height: 12,
            child: IgnorePointer(
              child: DecoratedBox(
                key: const ValueKey('filters-active-dot'),
                decoration: BoxDecoration(
                  color: AppColors.errorRed,
                  shape: BoxShape.circle,
                  border: Border.all(color: themed(AppColors.primary0), width: 2),
                ),
              ),
            ),
          ),
        if (showEmptyCategoryMessage)
          Positioned.fill(
            child: IgnorePointer(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: Text(
                    _filters.isActive
                        ? say(
                            context,
                            en: 'No products match these filters',
                            ar: 'لا توجد منتجات تطابق هذه الفلاتر',
                          )
                        : say(
                            context,
                            en: 'No products in this category yet',
                            ar: 'لا توجد منتجات في هذا القسم بعد',
                          ),
                    key: const ValueKey('empty-category-message'),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// The pill order of the Figma Homepage: All, Tshirts, Jeans, Shoes, Hoodie.
const List<String> designCategoryOrder = ['tshirts', 'jeans', 'shoes', 'hoodie'];

/// The categories in the design's order (the server sends the newest first);
/// categories the design does not know follow, in the server's order.
List<CatalogCategory> sortCategoriesLikeDesign(List<CatalogCategory> categories) {
  int rank(CatalogCategory category) {
    final keys = [category.slug, category.nameEn].map((v) => v.trim().toLowerCase());
    for (final key in keys) {
      final index = designCategoryOrder.indexOf(key);
      if (index >= 0) return index;
    }
    return designCategoryOrder.length;
  }

  final order = List<int>.generate(categories.length, (i) => i);
  order.sort((a, b) {
    final byRank = rank(categories[a]).compareTo(rank(categories[b]));
    return byRank != 0 ? byRank : a.compareTo(b);
  });
  return [for (final i in order) categories[i]];
}
