import 'package:flutter/material.dart';

import '../design/feedback.dart';
import '../design/theme.dart';

/// The toast for taking something away (a favourite, a saved item): the same card as the
/// other toasts, with a black disc and an X instead of the green check.
void showRemoved(BuildContext context, String message) {
  AppFeedback.show(
    context,
    FeedbackKind.info,
    message,
    accent: AppColors.primary900,
    leading: const Icon(
      Icons.close_rounded,
      key: ValueKey('removed-mark'),
      color: Colors.white,
      size: 24,
    ),
  );
}
