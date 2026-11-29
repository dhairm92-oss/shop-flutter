// Hand-written (not generated): the small red number on the bell of every screen.
// The generated views wrap their bell picture in BellBadge (see the note in each view's header);
// the number comes from UnreadBell.count, which the app keeps up to date (UnreadBellWatcher).
// ignore_for_file: type=lint
import 'package:flutter/material.dart';

import 'theme.dart';

/// How many notifications the customer has not read yet (0 hides the badge).
class UnreadBell {
  UnreadBell._();

  static final ValueNotifier<int> count = ValueNotifier<int>(0);
}

/// The bell picture with the unread number on its top corner.
class BellBadge extends StatelessWidget {
  const BellBadge({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    return ValueListenableBuilder<int>(
      valueListenable: UnreadBell.count,
      builder: (context, unread, _) {
        return Stack(
          fit: StackFit.expand,
          clipBehavior: Clip.none,
          children: [
            child,
            if (unread > 0)
              Positioned(
                right: -6,
                top: -6,
                child: IgnorePointer(
                  child: Container(
                    key: const ValueKey('bell-badge'),
                    constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: themed(AppColors.errorRed),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: themed(AppColors.primary0), width: 1.5),
                    ),
                    child: Text(
                      unread > 9 ? '9+' : '$unread',
                      style: const TextStyle(
                        color: Color(0xFFFFFFFF),
                        fontSize: 9,
                        fontWeight: FontWeight.w700,
                        height: 1.1,
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}
