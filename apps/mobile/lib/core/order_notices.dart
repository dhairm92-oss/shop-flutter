import 'package:flutter/material.dart';

import '../design/feedback.dart';

/// What one notification says: an icon, a title and one line under it.
class OrderNotice {
  const OrderNotice({required this.icon, required this.title, required this.subtitle});

  final IconData icon;
  final String title;
  final String subtitle;
}

/// The words (English now, Arabic by [say]) of a notification kind from the server:
/// ORDER_<STATUS> when an order moves, or COURIER_ASSIGNED (then [detail] is the courier's name).
OrderNotice noticeOf(BuildContext context, String kind, {String detail = ''}) {
  switch (kind) {
    case 'ORDER_PLACED':
      return OrderNotice(
        icon: Icons.receipt_long_outlined,
        title: say(context, en: 'Order Placed!', ar: 'تم تأكيد طلبك!'),
        subtitle: say(
          context,
          en: 'We got your order and will start packing it.',
          ar: 'وصلنا طلبك وسنبدأ بتجهيزه.',
        ),
      );
    case 'ORDER_PACKING':
      return OrderNotice(
        icon: Icons.inventory_2_outlined,
        title: say(context, en: 'Packing Your Order', ar: 'جاري تجهيز طلبك'),
        subtitle: say(context, en: 'Your items are being packed.', ar: 'نقوم بتغليف منتجاتك الآن.'),
      );
    case 'ORDER_PICKED':
      return OrderNotice(
        icon: Icons.local_shipping_outlined,
        title: say(context, en: 'Order Picked Up!', ar: 'تم استلام طلبك!'),
        subtitle: say(
          context,
          en: 'Our courier picked up your order.',
          ar: 'استلم مندوب التوصيل طلبك.',
        ),
      );
    case 'ORDER_IN_TRANSIT':
      return OrderNotice(
        icon: Icons.location_on_outlined,
        title: say(context, en: 'Your Order Is On Its Way!', ar: 'طلبك في الطريق إليك!'),
        subtitle: say(context, en: 'Track it in real-time.', ar: 'تتبّع طلبك لحظة بلحظة.'),
      );
    case 'ORDER_DELIVERED':
      return OrderNotice(
        icon: Icons.check_circle_outline,
        title: say(context, en: 'Order Delivered!', ar: 'تم توصيل طلبك!'),
        subtitle: say(
          context,
          en: 'Enjoy it, and leave a review.',
          ar: 'نتمنى أن ينال إعجابك، شاركنا تقييمك.',
        ),
      );
    case 'ORDER_CANCELLED':
      return OrderNotice(
        icon: Icons.cancel_outlined,
        title: say(context, en: 'Order Cancelled', ar: 'تم إلغاء الطلب'),
        subtitle: say(context, en: 'Your order was cancelled.', ar: 'تم إلغاء طلبك.'),
      );
    case 'COURIER_ASSIGNED':
      return OrderNotice(
        icon: Icons.two_wheeler_outlined,
        title: say(context, en: 'Courier Assigned', ar: 'تم تعيين مندوب'),
        subtitle: detail.isEmpty
            ? say(context, en: 'A courier will deliver your order.', ar: 'سيوصّل مندوب طلبك.')
            : say(context, en: '$detail will deliver your order.', ar: 'سيوصّل $detail طلبك.'),
      );
    default:
      return OrderNotice(
        icon: Icons.notifications_none_outlined,
        title: say(context, en: 'Order Update', ar: 'تحديث على طلبك'),
        subtitle: say(context, en: 'There is news about your order.', ar: 'هناك جديد بخصوص طلبك.'),
      );
  }
}

/// The short message shown when an order moves while the person is looking at it (null for
/// a status that needs no message).
String? statusToast(BuildContext context, String status) {
  switch (status) {
    case 'PACKING':
    case 'PICKED':
    case 'IN_TRANSIT':
    case 'DELIVERED':
    case 'CANCELLED':
      return noticeOf(context, 'ORDER_$status').title;
    default:
      return null;
  }
}
