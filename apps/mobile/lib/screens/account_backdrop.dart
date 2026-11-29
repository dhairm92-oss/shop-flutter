import 'package:flutter/material.dart';

import '../design/theme.dart';

/// The soft glowing background behind the Account pages (dark: ink with lavender and rose glows;
/// light: a pale lavender wash with the same glows). Built by hand, a design sync never touches it.
class AccountBackdrop extends StatelessWidget {
  const AccountBackdrop({super.key});

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    Widget glow(Color color, double size) => Container(
      width: size,
      height: size,
      decoration: BoxDecoration(shape: BoxShape.circle, gradient: RadialGradient(colors: [color, color.withOpacity(0)])),
    );
    return IgnorePointer(
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: dark ? const [Color(0xFF0E0E13), Color(0xFF16112B), Color(0xFF0E0E13)] : const [Color(0xFFF6F3FF), Color(0xFFFFFFFF), Color(0xFFFDF2F8)],
          ),
        ),
        child: Stack(
          clipBehavior: Clip.hardEdge,
          children: [
            PositionedDirectional(top: -120, end: -120, child: glow(dark ? const Color(0x558B5CF6) : const Color(0x33A78BFA), 380)),
            PositionedDirectional(bottom: 40, start: -140, child: glow(dark ? const Color(0x44EC4899) : const Color(0x26F472B6), 360)),
          ],
        ),
      ),
    );
  }
}

/// A frosted card that holds a group of rows.
class GlassGroup extends StatelessWidget {
  const GlassGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      margin: const EdgeInsets.fromLTRB(24, 0, 24, 14),
      decoration: BoxDecoration(
        color: dark ? const Color(0x0FFFFFFF) : const Color(0xCCFFFFFF),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: dark ? const Color(0x1FFFFFFF) : const Color(0x14000000)),
        boxShadow: dark ? null : const [BoxShadow(color: Color(0x148B5CF6), blurRadius: 24, offset: Offset(0, 8))],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(children: children),
    );
  }
}

/// The round tinted badge behind a row's icon.
class IconBadge extends StatelessWidget {
  const IconBadge({super.key, required this.icon, this.danger = false});

  final IconData icon;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger ? themed(AppColors.errorRed) : const Color(0xFF8B5CF6);
    return Container(
      width: 38,
      height: 38,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        gradient: LinearGradient(colors: [color.withOpacity(0.28), color.withOpacity(0.10)], begin: Alignment.topLeft, end: Alignment.bottomRight),
        border: Border.all(color: color.withOpacity(0.25)),
      ),
      child: Icon(icon, size: 20, color: danger ? color : (Theme.of(context).brightness == Brightness.dark ? const Color(0xFFC4B5FD) : const Color(0xFF7C3AED))),
    );
  }
}
