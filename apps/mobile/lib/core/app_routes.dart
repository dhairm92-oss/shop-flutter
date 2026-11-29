import 'package:flutter/widgets.dart';

import '../screens/account_screen.dart';
import '../screens/customer_service_screen.dart';
import '../screens/faqs_screen.dart';
import '../screens/help_center_screen.dart';
import '../screens/my_details_screen.dart';
import '../screens/new_card_screen.dart';
import '../screens/payment_methods_screen.dart';
import 'account_routes.dart';
import '../screens/my_orders_screen.dart';

/// Screens built by hand (not from a Figma sync), so a design sync never rewrites their routes.
/// DesignRoutes (generated) keeps the screens that came from Figma; the app uses both.
class AppRoutes {
  AppRoutes._();

  /// My Orders: the Ongoing and Completed lists of this device's orders.
  static const String myOrders = '/my-orders';

  /// Account: the Account tab of the bottom bar.
  static const String account = '/account';

  static Map<String, WidgetBuilder> get all => {
    myOrders: (_) => const MyOrdersScreen(),
    account: (_) => const AccountScreen(),
    AccountRoutes.myDetails: (_) => const MyDetailsScreen(),
    AccountRoutes.paymentMethods: (_) => const PaymentMethodsScreen(),
    AccountRoutes.faqs: (_) => const FaqsScreen(),
    AccountRoutes.helpCenter: (_) => const HelpCenterScreen(),
    AccountRoutes.newCard: (_) => const NewCardScreen(),
    AccountRoutes.customerService: (_) => const CustomerServiceScreen(),
  };
}
