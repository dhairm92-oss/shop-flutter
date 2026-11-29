import 'package:flutter/material.dart';

import '../core/navigation.dart';
import '../core/removed_feedback.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/product_details_view.dart';
import '../services/api_client.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The ProductDetails screen. It loads the selected store item through [ApiClient] and hands it to
/// [ProductDetailsView]; the item id comes from [itemId] or from the route argument (a String,
/// a StoreItem or a Map holding `id`).
class ProductDetailsScreen extends StatefulWidget {
  const ProductDetailsScreen({super.key, this.itemId = '', this.apiClient});

  final String itemId;

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<ProductDetailsScreen> createState() => _ProductDetailsScreenState();
}

class _ProductDetailsScreenState extends State<ProductDetailsScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  StoreItem? _item;
  ReviewSummary? _reviews;

  /// Sizes from the API; null while they load or when loading failed.
  List<StoreItemSize>? _sizes;

  /// Index of the chosen size in [_sizes], or null before the user picks one.
  int? _selectedSize;
  bool _favorite = false;
  bool _toggling = false;
  bool _started = false;
  String _id = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _id = _resolveId();
    _load();
  }

  String _resolveId() {
    final given = widget.itemId.trim();
    if (given.isNotEmpty) return given;
    final args = ModalRoute.of(context)?.settings.arguments;
    if (args is String) return args.trim();
    if (args is StoreItem) return args.id;
    if (args is Map) {
      final value = args['id'] ?? args['itemId'];
      if (value is String) return value.trim();
    }
    return '';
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
    if (_id.isEmpty) {
      AppFeedback.error(
        context,
        say(
          context,
          en: 'Could not load this item.',
          ar: 'تعذر تحميل هذا المنتج.',
        ),
      );
      return;
    }
    try {
      final item = await _api.getStoreItem(_id);
      if (!mounted) return;
      setState(() => _item = item);
      await Future.wait([_loadReviews(), _loadFavorite(), _loadSizes()]);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    }
  }

  Future<void> _loadReviews() async {
    try {
      final summary = await _api.getStoreReviews(_id);
      if (!mounted) return;
      setState(() => _reviews = summary);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    }
  }

  Future<void> _loadSizes() async {
    try {
      final sizes = await _api.listItemSizes(_id);
      if (!mounted) return;
      setState(() {
        _sizes = sizes;
        final chosen = _selectedSize;
        if (chosen != null && chosen >= sizes.length) _selectedSize = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _sizes = null;
        _selectedSize = null;
      });
      AppFeedback.error(context, _messageOf(error));
    }
  }

  void _selectSize(int index) {
    final sizes = _sizes;
    if (sizes == null || index < 0 || index >= sizes.length) return;
    setState(() => _selectedSize = index);
  }

  Future<void> _loadFavorite() async {
    try {
      final entries = await _api.listStoreFavorites();
      if (!mounted) return;
      setState(() {
        _favorite = entries.any(
          (entry) => (entry['itemId'] ?? entry['id'] ?? '').toString() == _id,
        );
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _favorite = false);
    }
  }

  Future<void> _toggleFavorite() async {
    if (_toggling || _item == null) return;
    setState(() => _toggling = true);
    try {
      final answer = await _api.toggleStoreFavorite(_id);
      if (!mounted) return;
      // trust the server's answer when it gives one, otherwise flip the heart
      final reported = answer['favorited'];
      final added = reported is bool ? reported : !_favorite;
      setState(() => _favorite = added);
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
    } finally {
      if (mounted) setState(() => _toggling = false);
    }
  }

  bool _adding = false;

  /// Puts the item with the chosen size in the cart (one tap at a time).
  Future<void> _addToCart() async {
    final sizes = _sizes;
    if (_item == null || _adding) return;
    final choose = sizes != null && sizes.isNotEmpty;
    final chosen = _selectedSize;
    if (choose && chosen == null) {
      AppFeedback.info(
        context,
        say(context, en: 'Choose a size first', ar: 'اختر المقاس أولاً'),
      );
      return;
    }
    _adding = true;
    try {
      await _api.addToStoreCart(
        _id,
        size: choose && chosen != null ? sizes![chosen].title : null,
      );
      if (!mounted) return;
      AppFeedback.success(
        context,
        say(context, en: 'Added to cart', ar: 'تمت الإضافة إلى السلة'),
      );
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      _adding = false;
    }
  }

  void _openBell() =>
      Navigator.of(context).pushNamed(DesignRoutes.notifications);

  void _openReviews() {
    Navigator.of(context).pushNamed(DesignRoutes.reviews, arguments: _id);
  }

  String _ratingText(ReviewSummary? reviews) {
    if (reviews == null) return '';
    return '${reviews.average.toStringAsFixed(1)}/5';
  }

  String _countText(ReviewSummary? reviews) {
    if (reviews == null) return '';
    final count = reviews.count;
    return say(context, en: ' ($count reviews)', ar: ' ($count تقييم)');
  }

  @override
  Widget build(BuildContext context) {
    final item = _item;
    final sizes = _sizes;
    return ProductDetailsView(
      regularFitSloganText: item?.regularFitSlogan ?? '',
      priceText: item?.price ?? '',
      ratingText: _ratingText(_reviews),
      countText: _countText(_reviews),
      descriptionText: item?.category ?? '',
      imageUrl: _api.resolveImageUrl(item?.image),
      // null while loading or after an error; the API's titles otherwise
      smalls: sizes
          ?.map((size) => ProductDetailsSmallItem(title: size.title))
          .toList(),
      onSmallsTap: _selectSize,
      selectedSmall: _selectedSize,
      chooseSizeText: say(context, en: 'Choose size', ar: 'اختر المقاس'),
      favorite: _favorite,
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      onHeart: _toggleFavorite,
      onAddToCart: _addToCart,
      onV40545Reviews: _openReviews,
      onBell: _openBell,
    );
  }
}
