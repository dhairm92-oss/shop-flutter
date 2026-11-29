import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/navigation.dart';
import '../core/order_notices.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/track_order_view.dart';
import '../services/api_client.dart';
import 'saved_items_screen.dart' show openNotifications;
import 'track_map.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The Track Order screen of one order: the route on the map and the four steps
/// (Packing, Picked, In Transit, Delivered) up to where the order is. The order comes from the
/// server (its status and courier are set by the admin); while the screen is open it is read again
/// every few seconds so a change shows up by itself.
class TrackOrderScreen extends StatefulWidget {
  const TrackOrderScreen({
    super.key,
    required this.order,
    this.apiClient,
    this.pollInterval = const Duration(seconds: 8),
    this.dial,
    this.mapBuilder,
  });

  final StoreOrder order;

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  /// How often the order is read again (null stops it).
  final Duration? pollInterval;

  /// Opens the phone's dialer for a tel: address (true when it opened). Replaceable so tests can run offline.
  final Future<bool> Function(Uri uri)? dial;

  /// Draws the real map (replaceable so tests never touch the network).
  final TrackMapBuilder? mapBuilder;

  /// The step the order is on: 0 Packing, 1 Picked, 2 In Transit, 3 Delivered.
  static int stepOf(String status) {
    switch (status) {
      case 'PICKED':
        return 1;
      case 'IN_TRANSIT':
        return 2;
      case 'DELIVERED':
        return 3;
      default:
        return 0;
    }
  }

  static const List<String> _months = <String>[
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  /// "3 Nov 2026" (empty when the date is unknown).
  static String _date(String iso) {
    final date = DateTime.tryParse(iso)?.toLocal();
    if (date == null) return '';
    return '${date.day} ${_months[date.month - 1]} ${date.year}';
  }

  @override
  State<TrackOrderScreen> createState() => _TrackOrderScreenState();
}

class _TrackOrderScreenState extends State<TrackOrderScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  late StoreOrder _order = widget.order;
  Timer? _poll;
  bool _polling = false;

  @override
  void initState() {
    super.initState();
    final every = widget.pollInterval;
    if (every != null) _poll = Timer.periodic(every, (_) => _refresh());
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  /// Reads this order again; a failure keeps what is shown and the next round tries again.
  Future<void> _refresh() async {
    if (_polling) return;
    _polling = true;
    try {
      final orders = await _api.listStoreOrders();
      if (!mounted) return;
      for (final next in orders) {
        if (next.id != _order.id) continue;
        final moved = next.status != _order.status;
        if (moved ||
            next.courierName != _order.courierName ||
            next.courierPhone != _order.courierPhone ||
            next.courierLat != _order.courierLat ||
            next.courierLng != _order.courierLng) {
          setState(() => _order = next);
        }
        // the step moved while the person is looking: say so
        final text = moved ? statusToast(context, next.status) : null;
        if (text != null) AppFeedback.info(context, text);
        break;
      }
    } catch (_) {
      // keep the order on screen
    } finally {
      _polling = false;
    }
  }

  /// Dials the courier; where the phone cannot (a computer) the number is copied instead.
  Future<void> _call() async {
    final phone = _order.courierPhone.trim();
    if (phone.isEmpty) {
      AppFeedback.info(
        context,
        say(context, en: 'No courier has been assigned yet', ar: 'لم يتم تعيين مندوب بعد'),
      );
      return;
    }
    var dialed = false;
    try {
      final Future<bool> Function(Uri) open = widget.dial ?? launchUrl;
      dialed = await open(Uri(scheme: 'tel', path: phone.replaceAll(RegExp(r'[\s()-]'), '')));
    } catch (_) {
      dialed = false;
    }
    if (dialed || !mounted) return;
    // the copy runs on its own (a computer's clipboard can be slow); the person is told at once
    unawaited(Clipboard.setData(ClipboardData(text: phone)).catchError((Object _) {}));
    AppFeedback.info(
      context,
      say(context, en: 'Number copied: $phone', ar: 'تم نسخ الرقم: $phone'),
    );
  }

  @override
  Widget build(BuildContext context) {
    final order = _order;
    final at = TrackOrderScreen.stepOf(order.status);
    final placed = TrackOrderScreen._date(order.createdAt);
    final steps = <TrackStep>[
      TrackStep(
        title: say(context, en: 'Packing', ar: 'قيد التجهيز'),
        subtitle: placed.isEmpty
            ? say(context, en: 'Your order was placed', ar: 'تم تأكيد طلبك')
            : say(context, en: 'Order placed on $placed', ar: 'تم تأكيد الطلب في $placed'),
        done: at >= 0,
      ),
      TrackStep(
        title: say(context, en: 'Picked', ar: 'تم الاستلام'),
        subtitle: say(
          context,
          en: 'Picked up by our courier',
          ar: 'استلمه مندوب التوصيل',
        ),
        done: at >= 1,
      ),
      TrackStep(
        title: say(context, en: 'In Transit', ar: 'في الطريق'),
        subtitle: say(context, en: 'On its way to you', ar: 'في طريقه إليك'),
        done: at >= 2,
      ),
      TrackStep(
        title: say(context, en: 'Delivered', ar: 'تم التوصيل'),
        subtitle: order.address.isNotEmpty
            ? order.address
            : say(context, en: 'To your delivery address', ar: 'إلى عنوان التوصيل'),
        done: at >= 3,
      ),
    ];
    // the truck is on the road while the order is picked or in transit
    final truckAt = at == 1 ? 0.25 : (at == 2 ? 0.545 : null);
    // the real map when the delivery address has a pin; the courier shows on it while carrying the order
    final destLat = order.destLat;
    final destLng = order.destLng;
    final courierLat = order.courierLat;
    final courierLng = order.courierLng;
    final destination = destLat != null && destLng != null ? LatLng(destLat, destLng) : null;
    final courier = courierLat != null && courierLng != null ? LatLng(courierLat, courierLng) : null;
    return TrackOrderView(
      liveMap: destination == null ? null : (widget.mapBuilder ?? buildTrackMap)(context, destination, courier),
      title: say(context, en: 'Track Order', ar: 'تتبع الطلب'),
      sheetTitle: say(context, en: 'Order Status', ar: 'حالة الطلب'),
      steps: steps,
      courierName: order.courierName.isNotEmpty
          ? order.courierName
          : say(context, en: 'Your courier', ar: 'مندوبك'),
      courierRole: order.courierName.isNotEmpty
          ? say(context, en: 'Delivery Guy', ar: 'مندوب التوصيل')
          : say(context, en: 'Will be assigned soon', ar: 'سيتم تعيينه قريباً'),
      truckAt: truckAt,
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      onClose: () => goBack(context, fallback: DesignRoutes.homepage),
      onBell: () => openNotifications(context),
      onCall: _call,
    );
  }
}
