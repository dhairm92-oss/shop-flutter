import 'dart:async';

import 'package:flutter/material.dart';

import '../core/animated_tab_bar.dart';
import '../core/navigation.dart';
import '../core/order_notices.dart';
import '../core/store_filters.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/my_orders_view.dart';
import '../services/api_client.dart';
import 'saved_items_screen.dart' show openHome, openNotifications, openSearch;
import 'track_order_screen.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// One card of the list: one product of one order.
class _Entry {
  const _Entry(this.order, this.line);
  final StoreOrder order;
  final StoreOrderLine line;
}

/// The My Orders screen: the Ongoing and Completed lists of this device's real orders, the empty
/// message, Track Order for an order on its way and Leave Review for a delivered one. Its look comes
/// from the Figma frames (MyOrdersView, built by hand from them); a design sync never changes this file.
class MyOrdersScreen extends StatefulWidget {
  const MyOrdersScreen({
    super.key,
    this.apiClient,
    this.initialTab = MyOrdersTab.ongoing,
    this.pollInterval = const Duration(seconds: 15),
  });

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;
  final MyOrdersTab initialTab;

  /// How often the orders are read again while the screen is open, so a status the admin changes
  /// shows up without leaving the screen (null stops it).
  final Duration? pollInterval;

  @override
  State<MyOrdersScreen> createState() => _MyOrdersScreenState();
}

class _MyOrdersScreenState extends State<MyOrdersScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  late MyOrdersTab _tab = widget.initialTab;

  /// The orders of this device; null while they load.
  List<StoreOrder>? _orders;

  /// The product being reviewed (the Leave a Review sheet is open), the stars and the text.
  _Entry? _reviewing;
  int _rating = 5;
  final TextEditingController _comment = TextEditingController();
  bool _submitting = false;

  Timer? _poll;
  bool _polling = false;

  @override
  void initState() {
    super.initState();
    _load();
    final every = widget.pollInterval;
    if (every != null) _poll = Timer.periodic(every, (_) => _refresh());
  }

  @override
  void dispose() {
    _poll?.cancel();
    _comment.dispose();
    super.dispose();
  }

  /// Reads the orders again without a message when it fails (the list on screen stays as it is).
  Future<void> _refresh() async {
    if (_polling || _orders == null) return;
    _polling = true;
    try {
      final orders = await _api.listStoreOrders();
      if (!mounted) return;
      final before = {for (final o in _orders ?? const <StoreOrder>[]) o.id: o.status};
      setState(() => _orders = orders);
      // an order that moved while the person is looking says so
      for (final order in orders) {
        final was = before[order.id];
        if (was == null || was == order.status) continue;
        final text = statusToast(context, order.status);
        if (text != null) AppFeedback.info(context, text);
        break;
      }
    } catch (_) {
      // keep what is shown; the next round tries again
    } finally {
      _polling = false;
    }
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
      final orders = await _api.listStoreOrders();
      if (!mounted) return;
      setState(() => _orders = orders);
    } catch (error) {
      if (!mounted) return;
      setState(() => _orders = const <StoreOrder>[]);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// The cards of the open tab, newest order first.
  List<_Entry> get _entries {
    final orders = _orders ?? const <StoreOrder>[];
    return [
      for (final order in orders)
        if (_tab == MyOrdersTab.ongoing ? order.isOngoing : order.isCompleted)
          for (final line in order.items) _Entry(order, line),
    ];
  }

  String _statusOf(StoreOrder order) {
    switch (order.status) {
      case 'PICKED':
        return say(context, en: 'Picked', ar: 'تم الاستلام');
      case 'IN_TRANSIT':
        return say(context, en: 'In Transit', ar: 'في الطريق');
      case 'DELIVERED':
        return say(context, en: 'Completed', ar: 'مكتمل');
      default:
        return say(context, en: 'Packing', ar: 'قيد التجهيز');
    }
  }

  MyOrdersCard _cardOf(_Entry entry) {
    final line = entry.line;
    final completed = entry.order.isCompleted;
    final size = line.size.isEmpty ? '' : 'Size ${line.size}';
    final qty = line.quantity > 1
        ? say(context, en: 'Qty ${line.quantity}', ar: 'الكمية ${line.quantity}')
        : '';
    return MyOrdersCard(
      image: _api.resolveImageUrl(line.image),
      title: line.title,
      size: [size, qty].where((part) => part.isNotEmpty).join(' · '),
      price: StoreFilters.formatPrice(line.lineTotal),
      status: _statusOf(entry.order),
      done: completed,
      action: !completed
          ? MyOrderAction.track
          : line.rating == null
          ? MyOrderAction.leaveReview
          : MyOrderAction.rated,
      rating: line.rating == null ? '' : '${line.rating}/5',
    );
  }

  void _track(int index) {
    final entries = _entries;
    if (index < 0 || index >= entries.length) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => TrackOrderScreen(order: entries[index].order, apiClient: _api, pollInterval: widget.pollInterval),
      ),
    );
  }

  void _openReview(int index) {
    final entries = _entries;
    if (index < 0 || index >= entries.length) return;
    _comment.clear();
    setState(() {
      _reviewing = entries[index];
      _rating = 5;
    });
  }

  void _closeReview() {
    if (_submitting) return;
    setState(() => _reviewing = null);
  }

  Future<void> _submitReview() async {
    final target = _reviewing;
    if (target == null || _submitting) return;
    if (_comment.text.trim().isEmpty) {
      AppFeedback.error(
        context,
        say(context, en: 'Please write your review.', ar: 'اكتب تقييمك أولاً.'),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      await _api.addStoreReview(target.line.itemId, rating: _rating, comment: _comment.text);
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _reviewing = null;
      });
      AppFeedback.success(
        context,
        say(context, en: 'Thanks for your review!', ar: 'شكراً على تقييمك!'),
      );
      _load();
    } catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// A tab of the bottom bar: Account is where we are (My Orders opens from it).
  void _onTab(AppTab tab) {
    switch (tab) {
      case AppTab.home:
        openHome(context);
      case AppTab.search:
        openSearch(context);
      case AppTab.saved:
        Navigator.of(context).pushNamed(DesignRoutes.savedItems);
      case AppTab.cart:
        Navigator.of(context).pushNamed(DesignRoutes.myCart);
      case AppTab.account:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final ongoing = _tab == MyOrdersTab.ongoing;
    final target = _reviewing;
    return MyOrdersView(
      title: say(context, en: 'My Orders', ar: 'طلباتي'),
      ongoingText: say(context, en: 'Ongoing', ar: 'الجارية'),
      completedText: say(context, en: 'Completed', ar: 'المكتملة'),
      trackText: say(context, en: 'Track Order', ar: 'تتبع الطلب'),
      leaveReviewText: say(context, en: 'Leave Review', ar: 'أضف تقييماً'),
      tab: _tab,
      loading: _orders == null,
      cards: [for (final entry in _entries) _cardOf(entry)],
      emptyTitle: ongoing
          ? say(context, en: 'No Ongoing Orders!', ar: 'لا توجد طلبات جارية!')
          : say(context, en: 'No Completed Orders!', ar: 'لا توجد طلبات مكتملة!'),
      emptyBody: ongoing
          ? say(
              context,
              en: 'You don’t have any ongoing orders at this time.',
              ar: 'ليس لديك أي طلبات جارية في الوقت الحالي.',
            )
          : say(
              context,
              en: 'You don’t have any completed orders yet.',
              ar: 'ليس لديك أي طلبات مكتملة حتى الآن.',
            ),
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      onBell: () => openNotifications(context),
      onTab: (tab) => setState(() => _tab = tab),
      onTrack: _track,
      onLeaveReview: _openReview,
      bottomBar: AnimatedTabBar(selected: AppTab.account, onTap: _onTab),
      overlay: target == null
          ? null
          : LeaveReviewSheet(
              rating: _rating,
              controller: _comment,
              submitting: _submitting,
              title: say(context, en: 'Leave a Review', ar: 'أضف تقييماً'),
              question: say(context, en: 'How was your order?', ar: 'كيف كان طلبك؟'),
              hint: say(
                context,
                en: 'Please give your rating and also your review.',
                ar: 'يرجى إعطاء تقييمك وكتابة رأيك.',
              ),
              placeholder: say(context, en: 'Write your review...', ar: 'اكتب تقييمك...'),
              submitText: say(context, en: 'Submit', ar: 'إرسال'),
              onRating: (n) => setState(() => _rating = n),
              onClose: _closeReview,
              onSubmit: _submitReview,
            ),
    );
  }
}
