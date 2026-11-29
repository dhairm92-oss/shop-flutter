// Hand-written from the Figma frame "Notifications" (measured on the 390 x 844 frame): the title row,
// the groups ("Today", "Yesterday", a date) and the lines under them, with the bottom bar. What each
// line says comes from the screen, so a design sync never changes this file.
// ignore_for_file: type=lint
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../theme.dart';
import '../bell_badge.dart';
import 'orders_canvas.dart';
import '../../core/localization/tr_text.dart';

/// One line of the list: icon, bold title, grey sentence under it.
class NotificationEntry {
  const NotificationEntry({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.unread = false,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  /// A dot at the right while the person has not seen it yet.
  final bool unread;
}

/// A heading ("Today") with its lines.
class NotificationGroup {
  const NotificationGroup(this.title, this.entries);

  final String title;
  final List<NotificationEntry> entries;
}

class NotificationsListView extends StatelessWidget {
  const NotificationsListView({
    super.key,
    this.title = 'Notifications',
    this.groups = const <NotificationGroup>[],
    this.onBack,
    this.onBell,
    this.onTap,
    this.bottomBar,
  });

  final String title;
  final List<NotificationGroup> groups;
  final VoidCallback? onBack;
  final VoidCallback? onBell;

  /// The position of the tapped line counted over all groups, from 0.
  final ValueChanged<int>? onTap;
  final Widget? bottomBar;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary400);
    final line = themed(AppColors.primary100);

    // every line gets its position over all groups
    var next = 0;
    final sections = <Widget>[];
    for (var g = 0; g < groups.length; g++) {
      final group = groups[g];
      final children = <Widget>[
        const SizedBox(height: 19),
        Padding(
          padding: const EdgeInsetsDirectional.only(start: 24),
          child: SizedBox(
            height: 22,
            child: TrText(group.title, style: AppText.b1Semibold.copyWith(color: ink)),
          ),
        ),
        const SizedBox(height: 16),
      ];
      for (var i = 0; i < group.entries.length; i++) {
        children.add(_entry(next++, group.entries[i], ink, grey));
        children.add(const SizedBox(height: 20));
        if (i < group.entries.length - 1) {
          children.add(Padding(
            padding: const EdgeInsetsDirectional.only(start: 61, end: 25),
            child: Container(height: 1, color: line),
          ));
          children.add(const SizedBox(height: 19));
        }
      }
      if (g < groups.length - 1) {
        children.add(Padding(
          padding: const EdgeInsetsDirectional.only(start: 24, end: 25),
          child: Container(height: 1, color: line),
        ));
      }
      sections.add(Column(crossAxisAlignment: CrossAxisAlignment.start, children: children));
    }

    return OrdersCanvas(
      children: [
        // the title row
        PositionedDirectional(
          start: 0,
          top: 61,
          width: 390,
          height: 28,
          child: IgnorePointer(
            child: Center(child: TrText(title, style: AppText.h3Semibold.copyWith(color: ink))),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('onBack'),
            behavior: HitTestBehavior.opaque,
            onTap: onBack,
            child: SvgPicture.asset('assets/figma/notifications-arrow-b103ac.svg', matchTextDirection: true, fit: BoxFit.contain),
          ),
        ),
        PositionedDirectional(
          start: 341,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('onBell'),
            behavior: HitTestBehavior.opaque,
            onTap: onBell,
            child: BellBadge(child: SvgPicture.asset('assets/figma/notifications-bell-8906d9.svg', fit: BoxFit.contain)),
          ),
        ),
        PositionedDirectional(start: 24, top: 112, width: 341, height: 1, child: Container(color: line)),

        // the groups, scrolling between the title row and the bottom bar
        PositionedDirectional(
          start: 0,
          top: 113,
          width: 390,
          height: 645,
          child: ListView(
            key: const ValueKey('notifications-list'),
            padding: const EdgeInsets.only(bottom: 24),
            children: sections,
          ),
        ),

        if (bottomBar != null) PositionedDirectional(start: 0, top: 758, width: 390, height: 86, child: bottomBar!),
      ],
    );
  }

  Widget _entry(int index, NotificationEntry entry, Color ink, Color grey) {
    return GestureDetector(
      key: ValueKey('notification-$index'),
      behavior: HitTestBehavior.opaque,
      onTap: () => onTap?.call(index),
      child: SizedBox(
        height: 39,
        child: Stack(
          children: [
            PositionedDirectional(start: 24, top: 8, width: 24, height: 24, child: Icon(entry.icon, size: 24, color: ink)),
            PositionedDirectional(
              start: 61,
              top: 0,
              end: 48,
              height: 20,
              child: TrText(
                entry.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppText.b2Semibold.copyWith(color: ink),
              ),
            ),
            PositionedDirectional(
              start: 61,
              top: 21,
              end: 48,
              height: 18,
              child: TrText(
                entry.subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppText.b3Regular.copyWith(color: grey),
              ),
            ),
            if (entry.unread)
              PositionedDirectional(
                end: 25,
                top: 15,
                width: 8,
                height: 8,
                child: DecoratedBox(
                  key: ValueKey('notification-dot-$index'),
                  decoration: BoxDecoration(color: ink, shape: BoxShape.circle),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
