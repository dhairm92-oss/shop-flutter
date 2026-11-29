import 'dart:async';

import 'package:flutter/material.dart';

import '../core/animated_tab_bar.dart';
import '../core/navigation.dart';
import '../core/order_notices.dart';
import '../design/feedback.dart';
import '../design/bell_badge.dart';
import '../design/routes.dart';
import '../design/screens/my_orders_view.dart' show MyOrdersTab;
import '../design/screens/notifications3_view.dart';
import '../design/screens/notifications_list_view.dart';
import '../services/api_client.dart';
import 'my_orders_screen.dart';
import 'saved_items_screen.dart' show openAccount, openCart, openHome, openSearch;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The Notifications screen: what happened to this device's orders (placed, packed, picked up, on its
/// way, delivered, a courier assigned), newest first under "Today", "Yesterday" and the date. Its look
/// comes from the Figma frame (NotificationsListView, built by hand from it); the empty design shows
/// when there is nothing yet. Opening it marks everything as seen; a design sync never changes this file.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({
    super.key,
    this.apiClient,
    this.pollInterval = const Duration(seconds: 15),
  });

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  /// How often the list is read again while the screen is open (null stops it).
  final Duration? pollInterval;

  static const List<String> _months = <String>[
    'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
    'November', 'December',
  ];
  static const List<String> _monthsAr = <String>[
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر',
    'نوفمبر', 'ديسمبر',
  ];

  /// The group heading of a moment: "Today", "Yesterday", or "November 7, 2026".
  static String groupTitle(BuildContext context, DateTime moment, DateTime now) {
    final day = DateTime(moment.year, moment.month, moment.day);
    final today = DateTime(now.year, now.month, now.day);
    final gap = today.difference(day).inDays;
    if (gap == 0) return say(context, en: 'Today', ar: 'اليوم');
    if (gap == 1) return say(context, en: 'Yesterday', ar: 'أمس');
    return say(
      context,
      en: '${_months[day.month - 1]} ${day.day}, ${day.year}',
      ar: '${day.day} ${_monthsAr[day.month - 1]} ${day.year}',
    );
  }

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  /// Newest first; null while the first answer is on its way.
  List<StoreNotification>? _items;

  /// The ones that were unread when the screen first saw them keep their dot while it is open.
  final Set<String> _fresh = <String>{};
  Timer? _poll;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
    final every = widget.pollInterval;
    if (every != null) _poll = Timer.periodic(every, (_) => _load());
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    if (_busy) return;
    _busy = true;
    try {
      final items = await _api.listStoreNotifications();
      if (!mounted) return;
      final unread = items.where((n) => !n.read).toList();
      setState(() {
        _fresh.addAll(unread.map((n) => n.id));
        _items = items;
      });
      if (unread.isNotEmpty) await _markSeen();
      UnreadBell.count.value = 0;
    } catch (_) {
      // nothing to show yet: the empty design; a later round tries again
      if (mounted) setState(() => _items ??= const <StoreNotification>[]);
    } finally {
      _busy = false;
    }
  }

  Future<void> _markSeen() async {
    try {
      await _api.markStoreNotificationsRead();
    } catch (_) {
      // still unread on the server; it is marked again next time
    }
  }

  void _open(StoreNotification notification) {
    if (notification.kind == 'ORDER_CANCELLED') return;
    final delivered = notification.kind == 'ORDER_DELIVERED';
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => MyOrdersScreen(
          apiClient: _api,
          initialTab: delivered ? MyOrdersTab.completed : MyOrdersTab.ongoing,
          pollInterval: widget.pollInterval,
        ),
      ),
    );
  }

  List<NotificationGroup> _groups(List<StoreNotification> items) {
    final now = DateTime.now();
    final groups = <NotificationGroup>[];
    final titles = <String>[];
    final lists = <List<NotificationEntry>>[];
    for (final item in items) {
      final moment = DateTime.tryParse(item.createdAt)?.toLocal() ?? now;
      final title = NotificationsScreen.groupTitle(context, moment, now);
      var at = titles.indexOf(title);
      if (at < 0) {
        titles.add(title);
        lists.add(<NotificationEntry>[]);
        at = titles.length - 1;
      }
      final notice = noticeOf(context, item.kind, detail: item.detail);
      lists[at].add(NotificationEntry(
        icon: notice.icon,
        title: notice.title,
        subtitle: notice.subtitle,
        unread: _fresh.contains(item.id),
      ));
    }
    for (var i = 0; i < titles.length; i++) {
      groups.add(NotificationGroup(titles[i], lists[i]));
    }
    return groups;
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    if (items != null && items.isEmpty) return const NotificationsEmptyBody();
    return NotificationsListView(
      title: say(context, en: 'Notifications', ar: 'الإشعارات'),
      // nothing is drawn under the title while the first answer loads (never sample notifications)
      groups: items == null ? const <NotificationGroup>[] : _groups(items),
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      // this screen is the notifications: the bell has nowhere else to go
      onBell: () {},
      onTap: (index) {
        if (items != null && index >= 0 && index < items.length) _open(items[index]);
      },
      // Figma draws Home as the selected tab on the Notifications screens
      bottomBar: AnimatedTabBar(
        selected: AppTab.home,
        onTap: (tab) => openNotificationsTab(context, tab),
      ),
    );
  }
}

/// The empty Notifications design with its buttons, shared by the two Notifications screens.
class NotificationsEmptyBody extends StatelessWidget {
  const NotificationsEmptyBody({super.key});

  @override
  Widget build(BuildContext context) {
    return Notifications3View(
      state: Notifications3State.empty,
      notificationsText: say(context, en: 'Notifications', ar: 'الإشعارات'),
      emptyMessage: say(
        context,
        en: 'You haven’t gotten any notifications yet!',
        ar: 'لم تصلك أي إشعارات بعد!',
      ),
      emptyMessage2: say(
        context,
        en: 'We’ll alert you when something cool happens.',
        ar: 'سنخبرك عندما يحدث شيء رائع.',
      ),
      searchText: say(context, en: 'Search', ar: 'البحث'),
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      // this screen is the notifications: the bell has nowhere else to go
      onBell: () {},
      onHome: () => openHome(context),
      onSearch: () => openSearch(context),
      onSaved: () => openSaved(context),
      onCart: () => openCart(context),
      onAccount: () => openAccount(context),
      // Figma draws Home as the selected tab on the Notifications screens
      bottomBar: AnimatedTabBar(
        selected: AppTab.home,
        onTap: (tab) => openNotificationsTab(context, tab),
      ),
    );
  }
}

/// The Saved tab opens the Saved Items screen on top of this one.
void openSaved(BuildContext context) {
  Navigator.of(context).pushNamed(DesignRoutes.savedItems);
}

/// A tab of the bottom bar, from the Notifications screens: Home, Search and Saved open their
/// screens, Cart opens My Cart and Account opens the Account screen.
void openNotificationsTab(BuildContext context, AppTab tab) {
  switch (tab) {
    case AppTab.home:
      openHome(context);
    case AppTab.search:
      openSearch(context);
    case AppTab.saved:
      openSaved(context);
    case AppTab.cart:
      openCart(context);
    case AppTab.account:
      openAccount(context);
  }
}
