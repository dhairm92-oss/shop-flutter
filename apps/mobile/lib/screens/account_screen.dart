import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../core/account_routes.dart';
import '../core/animated_tab_bar.dart';
import '../core/localization/locale_provider.dart';
import '../core/theme/theme_provider.dart';
import '../design/bell_badge.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/orders_canvas.dart';
import '../design/theme.dart';
import '../services/card_store.dart';
import '../services/session_store.dart';
import 'account_backdrop.dart';
import 'saved_items_screen.dart' show openCart, openHome, openNotifications, openSearch;

/// The Account tab: shortcuts to the customer's own things (orders, notifications, saved items,
/// delivery addresses), the look of the app (dark mode, language) and Log Out.
///
/// Built by hand (the Figma file has no Account frame yet), in the same 390 x 844 canvas and the same
/// type and colours as My Orders, so a design sync never touches it. The dark mode and language rows
/// need the app's settings (Riverpod); without them (a plain widget test) those two rows are left out.
class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  /// The routes the rows open (kept here so the tests and the rows agree).
  static const String ordersRoute = '/my-orders';

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  /// The app's settings, when the screen runs inside the app.
  ProviderContainer? get _settings =>
      context.getInheritedWidgetOfExactType<UncontrolledProviderScope>()?.container;

  /// The "Logout?" question is showing.
  bool _asking = false;

  void _go(String route) => Navigator.of(context).pushNamed(route);

  void _onTab(AppTab tab) {
    switch (tab) {
      case AppTab.home:
        openHome(context);
      case AppTab.search:
        openSearch(context);
      case AppTab.saved:
        _go(DesignRoutes.savedItems);
      case AppTab.cart:
        openCart(context);
      case AppTab.account:
        break;
    }
  }

  void _setDark(bool dark) {
    _settings?.read(themeModeProvider.notifier).setThemeMode(dark ? ThemeMode.dark : ThemeMode.light);
    setState(() {});
  }

  void _toggleLanguage() {
    final settings = _settings;
    if (settings == null) return;
    final arabic = settings.read(localeProvider).languageCode == 'ar';
    settings.read(localeProvider.notifier).setLocale(Locale(arabic ? 'en' : 'ar'));
    setState(() {});
  }

  Future<void> _logOut() async {
    await SessionStore.clear();
    await CardStore.clear();
    if (!mounted) return;
    Navigator.of(context).pushNamedAndRemoveUntil(DesignRoutes.login, (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final settings = _settings;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final arabic = settings?.read(localeProvider).languageCode == 'ar';

    Widget thin() => Padding(
      padding: const EdgeInsetsDirectional.only(start: 70, end: 16),
      child: Container(height: 1, color: dark ? const Color(0x14FFFFFF) : const Color(0x0F000000)),
    );

    final rows = <Widget>[
      const _ProfileCard(),
      GlassGroup(children: [
        _Row(
          keyName: 'my-orders',
          icon: Icons.inventory_2_outlined,
          title: say(context, en: 'My Orders', ar: 'طلباتي'),
          onTap: () => _go(AccountScreen.ordersRoute),
        ),
        thin(),
        _Row(
          keyName: 'my-details',
          icon: Icons.person_outline_rounded,
          title: say(context, en: 'My Details', ar: 'بياناتي'),
          onTap: () => _go(AccountRoutes.myDetails),
        ),
        thin(),
        _Row(
          keyName: 'addresses',
          icon: Icons.location_on_outlined,
          title: say(context, en: 'Address Book', ar: 'دفتر العناوين'),
          onTap: () => _go(DesignRoutes.address),
        ),
        thin(),
        _Row(
          keyName: 'payment',
          icon: Icons.credit_card_outlined,
          title: say(context, en: 'Payment Methods', ar: 'طرق الدفع'),
          onTap: () => _go(AccountRoutes.paymentMethods),
        ),
        thin(),
        _Row(
          keyName: 'notifications',
          icon: Icons.notifications_none_rounded,
          title: say(context, en: 'Notifications', ar: 'الإشعارات'),
          onTap: () => openNotifications(context),
        ),
      ]),
      GlassGroup(children: [
        _Row(
          keyName: 'faqs',
          icon: Icons.help_outline_rounded,
          title: say(context, en: 'FAQs', ar: 'الأسئلة الشائعة'),
          onTap: () => _go(AccountRoutes.faqs),
        ),
        thin(),
        _Row(
          keyName: 'help',
          icon: Icons.headset_mic_outlined,
          title: say(context, en: 'Help Center', ar: 'مركز المساعدة'),
          onTap: () => _go(AccountRoutes.helpCenter),
        ),
      ]),
      if (settings != null)
        GlassGroup(children: [
          _Row(
            keyName: 'dark-mode',
            icon: Icons.dark_mode_outlined,
            title: say(context, en: 'Dark Mode', ar: 'الوضع الداكن'),
            onTap: () => _setDark(!dark),
            trailing: Switch(
              key: const ValueKey('account-dark-switch'),
              value: dark,
              onChanged: _setDark,
            ),
          ),
          thin(),
          _Row(
            keyName: 'language',
            icon: Icons.language,
            title: say(context, en: 'Language', ar: 'اللغة'),
            onTap: _toggleLanguage,
            value: arabic == true ? 'العربية' : 'English',
          ),
        ]),
      GlassGroup(children: [
        _Row(
          keyName: 'logout',
          icon: Icons.logout_rounded,
          title: say(context, en: 'Logout', ar: 'تسجيل الخروج'),
          onTap: () => setState(() => _asking = true),
          danger: true,
        ),
      ]),
      const SizedBox(height: 24),
    ];

    final ink = themed(AppColors.primary900);
    return OrdersCanvas(
      backdrop: const AccountBackdrop(),
      children: [
        PositionedDirectional(
          start: 0,
          top: 61,
          width: 390,
          height: 28,
          child: IgnorePointer(
            child: Center(child: Text(say(context, en: 'Account', ar: 'الحساب'), style: AppText.h4Semibold.copyWith(color: ink, fontWeight: FontWeight.w800))),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('account-back'),
            behavior: HitTestBehavior.opaque,
            onTap: () => openHome(context),
            child: SvgPicture.asset('assets/figma/mycart-arrow-44b362.svg', matchTextDirection: true, fit: BoxFit.contain),
          ),
        ),
        PositionedDirectional(
          start: 342,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('onBell'),
            behavior: HitTestBehavior.opaque,
            onTap: () => openNotifications(context),
            child: BellBadge(child: SvgPicture.asset('assets/figma/mycart-bell-02f9b1.svg', fit: BoxFit.contain)),
          ),
        ),
        PositionedDirectional(start: 24, top: 111, width: 342, height: 1, child: ColoredBox(color: themed(AppColors.primary100))),
        PositionedDirectional(
          start: 0,
          top: 112,
          width: 390,
          height: 646,
          child: ListView(
            key: const ValueKey('account-list'),
            padding: const EdgeInsets.only(top: 16),
            children: rows,
          ),
        ),
        PositionedDirectional(
          start: 0,
          top: 758,
          width: 390,
          height: 86,
          child: AnimatedTabBar(selected: AppTab.account, onTap: _onTab),
        ),
        if (_asking) Positioned.fill(child: _LogoutDialog(onYes: _logOut, onNo: () => setState(() => _asking = false))),
      ],
    );
  }
}

/// The customer's name and e-mail on a glowing card (from the saved session).
class _ProfileCard extends StatefulWidget {
  const _ProfileCard();

  @override
  State<_ProfileCard> createState() => _ProfileCardState();
}

class _ProfileCardState extends State<_ProfileCard> {
  Map<String, String>? _user;

  @override
  void initState() {
    super.initState();
    () async {
      try {
        final user = await SessionStore.user();
        if (mounted) setState(() => _user = user);
      } catch (_) {}
    }();
  }

  @override
  Widget build(BuildContext context) {
    final name = (_user?['name'] ?? '').trim();
    final email = (_user?['email'] ?? '').trim();
    final initial = name.isNotEmpty ? name.characters.first.toUpperCase() : (email.isNotEmpty ? email.characters.first.toUpperCase() : '؟');
    return Container(
      key: const ValueKey('account-profile'),
      margin: const EdgeInsets.fromLTRB(24, 0, 24, 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: const LinearGradient(colors: [Color(0xFF7C3AED), Color(0xFFEC4899)], begin: Alignment.topLeft, end: Alignment.bottomRight),
        boxShadow: const [BoxShadow(color: Color(0x558B5CF6), blurRadius: 28, offset: Offset(0, 10))],
      ),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, color: const Color(0x33FFFFFF), border: Border.all(color: const Color(0x66FFFFFF))),
            child: Text(initial, style: AppText.h4Semibold.copyWith(color: const Color(0xFFFFFFFF))),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  name.isEmpty ? say(context, en: 'Welcome', ar: 'أهلاً بك') : name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.b1Semibold.copyWith(color: const Color(0xFFFFFFFF)),
                ),
                if (email.isNotEmpty)
                  Text(email, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppText.b3Regular.copyWith(color: const Color(0xCCFFFFFF))),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.keyName,
    required this.icon,
    required this.title,
    required this.onTap,
    this.trailing,
    this.value,
    this.danger = false,
  });

  final String keyName;
  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final Widget? trailing;

  /// Plain text shown before the arrow (the current language).
  final String? value;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger ? themed(AppColors.errorRed) : themed(AppColors.primary900);
    return GestureDetector(
      key: ValueKey('account-$keyName'),
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: SizedBox(
        height: 62,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              IconBadge(icon: icon, danger: danger),
              const SizedBox(width: 14),
              Expanded(child: Text(title, style: AppText.b2Medium.copyWith(color: color))),
              if (value != null)
                Padding(
                  padding: const EdgeInsetsDirectional.only(end: 8),
                  child: Text(value!, style: AppText.b2Regular.copyWith(color: themed(AppColors.primary500))),
                ),
              trailing ??
                  (danger
                      ? const SizedBox.shrink()
                      : Icon(
                        Icons.chevron_right, // mirrors by itself: points left in Arabic
                        size: 22,
                        color: themed(AppColors.primary400),
                      )),
            ],
          ),
        ),
      ),
    );
  }
}

/// The "Logout?" question: dimmed screen, a white card with the red mark, "Yes, Logout" and "No, Cancel".
class _LogoutDialog extends StatelessWidget {
  const _LogoutDialog({required this.onYes, required this.onNo});

  final VoidCallback onYes;
  final VoidCallback onNo;

  @override
  Widget build(BuildContext context) {
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary500);
    final red = themed(AppColors.errorRed);
    final white = themed(AppColors.primary0);
    return Stack(
      key: const ValueKey('account-logout-dialog'),
      children: [
        Positioned.fill(
          child: GestureDetector(
            key: const ValueKey('account-logout-dim'),
            behavior: HitTestBehavior.opaque,
            onTap: onNo,
            child: const ColoredBox(color: Color(0x80000000)),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 262,
          width: 342,
          child: Container(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
            decoration: BoxDecoration(color: white, borderRadius: BorderRadius.circular(24)),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.error_outline_rounded, size: 56, color: red),
                const SizedBox(height: 16),
                Text(say(context, en: 'Logout?', ar: 'تسجيل الخروج؟'), style: AppText.h4Semibold.copyWith(color: ink)),
                const SizedBox(height: 8),
                Text(
                  say(context, en: 'Are you sure you want to logout?', ar: 'هل أنت متأكد أنك تريد تسجيل الخروج؟'),
                  textAlign: TextAlign.center,
                  style: AppText.b2Regular.copyWith(color: grey),
                ),
                const SizedBox(height: 24),
                GestureDetector(
                  key: const ValueKey('account-logout-yes'),
                  behavior: HitTestBehavior.opaque,
                  onTap: onYes,
                  child: Container(
                    height: 48,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: red, borderRadius: BorderRadius.circular(12)),
                    child: Text(say(context, en: 'Yes, Logout', ar: 'نعم، تسجيل الخروج'), style: AppText.b2Medium.copyWith(color: const Color(0xFFFFFFFF))),
                  ),
                ),
                const SizedBox(height: 12),
                GestureDetector(
                  key: const ValueKey('account-logout-no'),
                  behavior: HitTestBehavior.opaque,
                  onTap: onNo,
                  child: Container(
                    height: 48,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: themed(AppColors.primary200)),
                    ),
                    child: Text(say(context, en: 'No, Cancel', ar: 'لا، إلغاء'), style: AppText.b2Medium.copyWith(color: ink)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
