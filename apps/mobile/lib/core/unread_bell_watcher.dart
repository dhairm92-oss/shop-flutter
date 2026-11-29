import 'dart:async';

import 'package:flutter/widgets.dart';

import '../design/bell_badge.dart';
import '../services/api_client.dart';
import '../screens/verification_code_screen.dart' show createDefaultApiClient;

/// Keeps the number on the bell up to date: reads the notifications now and then (and when the
/// app comes back to the screen) and counts the unread ones. Lives above the whole app, so every
/// screen shows the same number. A failure keeps the last number and the next round tries again.
class UnreadBellWatcher extends StatefulWidget {
  const UnreadBellWatcher({
    super.key,
    required this.child,
    this.apiClient,
    this.every = const Duration(seconds: 15),
  });

  final Widget child;

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;
  final Duration every;

  @override
  State<UnreadBellWatcher> createState() => _UnreadBellWatcherState();
}

class _UnreadBellWatcherState extends State<UnreadBellWatcher> with WidgetsBindingObserver {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  Timer? _timer;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh();
    _timer = Timer.periodic(widget.every, (_) => _refresh());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh();
  }

  Future<void> _refresh() async {
    if (_busy) return;
    _busy = true;
    try {
      final items = await _api.listStoreNotifications();
      if (!mounted) return;
      UnreadBell.count.value = items.where((item) => !item.read).length;
    } catch (_) {
      // keep the last number
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
