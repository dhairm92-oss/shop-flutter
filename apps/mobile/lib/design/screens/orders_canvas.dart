// Hand-written (not generated): the 390 x 844 canvas of My Orders and Track Order.
// It is the same canvas the generated Figma views use: the design is drawn at its own size and scaled
// down on narrower phones. Its children use PositionedDirectional, so in Arabic (right to left)
// everything is mirrored by itself.
// ignore_for_file: type=lint
import 'package:flutter/material.dart';

import '../theme.dart';

class OrdersCanvas extends StatelessWidget {
  const OrdersCanvas({super.key, required this.children, this.background, this.backdrop});

  /// Painted behind the whole screen (the Account pages' glow); null keeps the plain colour.
  final Widget? backdrop;

  /// Positioned widgets in design coordinates (0..390 x 0..844).
  final List<Widget> children;

  /// The colour behind the canvas (the page colour when null).
  final Color? background;

  @override
  Widget build(BuildContext context) {
    // light or dark from the app's theme (and rebuilt when it changes)
    AppColors.sync(context);
    return Scaffold(
      backgroundColor: backdrop != null ? Colors.transparent : (background ?? themed(AppColors.primary0)),
      extendBody: true,
      body: Stack(fit: StackFit.expand, children: [
        if (backdrop != null) Positioned.fill(child: backdrop!),
        SafeArea(
        child: LayoutBuilder(
          builder: (context, box) {
            // drawn at the design size (390 x 844) and scaled down on narrower phones
            final scale = box.maxWidth < 390.0 ? box.maxWidth / 390.0 : 1.0;
            return SingleChildScrollView(
              child: Center(
                child: SizedBox(
                  width: 390.0 * scale,
                  height: 844.0 * scale,
                  child: FittedBox(
                    fit: BoxFit.contain,
                    alignment: Alignment.topLeft,
                    // follows the language: the children are PositionedDirectional (start / end), so in
                    // Arabic the whole screen is mirrored; the numbers stay as designed
                    child: SizedBox(
                      width: 390.0,
                      height: 844.0,
                      child: Stack(clipBehavior: Clip.hardEdge, children: children),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
      ]),
    );
  }
}
