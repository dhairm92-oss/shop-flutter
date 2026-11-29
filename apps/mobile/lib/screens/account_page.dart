import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../design/screens/orders_canvas.dart';
import '../design/theme.dart';
import 'account_backdrop.dart';

/// The frame of the pages that open from the Account list (My Details, Payment Methods, FAQs, Help Center):
/// the same 390 x 844 canvas as Account, a back arrow, a centred title, and a scrolling list under it.
/// Built by hand, so a design sync never touches it.
class AccountPage extends StatelessWidget {
  const AccountPage({super.key, required this.title, required this.children, this.footer, this.action, this.controller});

  final String title;
  final List<Widget> children;

  /// A bar pinned under the list (a button, a message box).
  final Widget? footer;

  /// An icon at the end of the title row (the phone of Customer Service).
  final Widget? action;

  /// Lets a page scroll its own list (the chat goes to its last message).
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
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
            child: Center(child: Text(title, style: AppText.h4Semibold.copyWith(color: ink, fontWeight: FontWeight.w800))),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('page-back'),
            behavior: HitTestBehavior.opaque,
            onTap: () => Navigator.of(context).maybePop(),
            child: SvgPicture.asset('assets/figma/mycart-arrow-44b362.svg', matchTextDirection: true, fit: BoxFit.contain),
          ),
        ),
        if (action != null) PositionedDirectional(end: 24, top: 61, width: 24, height: 24, child: action!),
        PositionedDirectional(start: 24, top: 111, width: 342, height: 1, child: ColoredBox(color: themed(AppColors.primary100))),
        if (footer != null) PositionedDirectional(start: 24, top: 764, width: 342, height: 64, child: footer!),
        PositionedDirectional(
          start: 0,
          top: 112,
          width: 390,
          height: footer == null ? 732 : 640,
          child: ListView(
            key: const ValueKey('page-list'),
            controller: controller,
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
            children: children,
          ),
        ),
      ],
    );
  }
}

/// A label with its value under it (My Details).
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: AppText.b3Regular.copyWith(color: themed(AppColors.primary500))),
          const SizedBox(height: 4),
          Text(value, style: AppText.b1Medium.copyWith(color: themed(AppColors.primary900))),
          const SizedBox(height: 12),
          Container(height: 1, color: themed(AppColors.primary100)),
        ],
      ),
    );
  }
}

/// A row with an icon, a title, an optional second line and an optional trailing widget.
class ActionRow extends StatelessWidget {
  const ActionRow({super.key, required this.icon, required this.title, this.subtitle, this.trailing, this.onTap});

  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: Theme.of(context).brightness == Brightness.dark ? const Color(0x0FFFFFFF) : const Color(0xCCFFFFFF),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: Theme.of(context).brightness == Brightness.dark ? const Color(0x1FFFFFFF) : const Color(0x14000000)),
        ),
        child: Row(
          children: [
            IconBadge(icon: icon),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: AppText.b2Medium.copyWith(color: ink)),
                  if (subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(subtitle!, style: AppText.b3Regular.copyWith(color: themed(AppColors.primary500))),
                  ],
                ],
              ),
            ),
            if (trailing != null) trailing!,
          ],
        ),
      ),
    );
  }
}
