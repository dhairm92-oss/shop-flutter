import 'package:flutter/widgets.dart';

/// The back arrow of every screen: goes back when there is a screen to go back to,
/// otherwise (the page was opened or refreshed straight from its address in the
/// browser) it opens [fallback] instead, so the arrow never does nothing.
void goBack(BuildContext context, {required String fallback, Object? arguments}) {
  final navigator = Navigator.of(context);
  if (navigator.canPop()) {
    navigator.pop();
    return;
  }
  navigator.pushReplacementNamed(fallback, arguments: arguments);
}
