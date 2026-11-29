import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../design/theme.dart';

/// The look shared by the sign-in screens (Sign Up, Login ...), the same dark premium backdrop as Onboarding.
/// Built by hand: a design sync never rewrites this file. Nothing here depends on the text direction, so the
/// screens look the same in Arabic and English.
class AuthKit {
  AuthKit._();

  static const Color ink = Color(0xFF111114);
  static const Color lavender = Color(0xFFC4B5FD);
  static const Color rose = Color(0xFFF9A8D4);
  static const Color error = Color(0xFFFCA5A5);
  static const Color white = Color(0xFFFFFFFF);
  static const double maxWidth = 440;
}

/// The dark backdrop with two soft glows and thin rings; [child] sits on top, centred and at most 440 wide.
class AuthBackdrop extends StatelessWidget {
  const AuthBackdrop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AuthKit.ink,
      body: Stack(
        children: [
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xFF0C0C0F), Color(0xFF18181F), Color(0xFF111114)],
                ),
              ),
            ),
          ),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(center: Alignment(0.7, -0.75), radius: 0.9, colors: [Color(0x358B5CF6), Color(0x008B5CF6)]),
              ),
            ),
          ),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(center: Alignment(-0.95, 0.9), radius: 0.8, colors: [Color(0x26EC4899), Color(0x00EC4899)]),
              ),
            ),
          ),
          Positioned.fill(child: CustomPaint(painter: _AuthRings())),
          Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: AuthKit.maxWidth), child: child),
          ),
        ],
      ),
    );
  }
}

class _AuthRings extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = const Color(0x12FFFFFF);
    final c = Offset(size.width * 0.5, size.height * 0.12);
    for (final r in const [0.45, 0.7, 0.95, 1.25]) {
      canvas.drawCircle(c, size.width * r, paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// A frosted card holding a form.
class AuthCard extends StatelessWidget {
  const AuthCard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: const Color(0x0FFFFFFF),
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: const Color(0x1FFFFFFF)),
        boxShadow: const [BoxShadow(color: Color(0x228B5CF6), blurRadius: 40)],
      ),
      child: child,
    );
  }
}

/// A labelled input on the dark card: an icon at the start, an optional widget at the end, an error under it.
class AuthField extends StatelessWidget {
  const AuthField({
    super.key,
    required this.controller,
    required this.label,
    required this.hint,
    required this.icon,
    this.obscure = false,
    this.error,
    this.onChanged,
    this.keyboardType,
    this.suffix,
    this.textInputAction,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final String label;
  final String hint;
  final IconData icon;
  final bool obscure;
  final String? error;
  final ValueChanged<String>? onChanged;
  final TextInputType? keyboardType;
  final Widget? suffix;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    OutlineInputBorder border(Color c) => OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c));
    final bad = error != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(label, style: AppText.b2Medium.copyWith(color: const Color(0xE6FFFFFF))),
        ),
        TextField(
          controller: controller,
          obscureText: obscure,
          onChanged: onChanged,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          onSubmitted: onSubmitted,
          cursorColor: AuthKit.lavender,
          style: AppText.b1Medium.copyWith(color: AuthKit.white),
          decoration: InputDecoration(
            hintText: hint,
            hintStyle: AppText.b2Regular.copyWith(color: const Color(0x66FFFFFF)),
            filled: true,
            fillColor: const Color(0x14FFFFFF),
            prefixIcon: Icon(icon, size: 20, color: const Color(0x99FFFFFF)),
            suffixIcon: suffix,
            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
            enabledBorder: border(bad ? AuthKit.error : const Color(0x1FFFFFFF)),
            focusedBorder: border(bad ? AuthKit.error : AuthKit.lavender),
          ),
        ),
        if (bad)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Row(
              children: [
                const Icon(Icons.error_outline_rounded, size: 16, color: AuthKit.error),
                const SizedBox(width: 6),
                Expanded(child: Text(error!, style: AppText.b3Medium.copyWith(color: AuthKit.error))),
              ],
            ),
          ),
      ],
    );
  }
}

/// The main white button; shows a spinner while [busy].
class AuthPrimaryButton extends StatelessWidget {
  const AuthPrimaryButton({super.key, required this.label, required this.onTap, this.busy = false, this.dim = false});

  final String label;
  final VoidCallback? onTap;
  final bool busy;
  final bool dim;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: busy ? null : onTap,
      child: AnimatedOpacity(
        duration: const Duration(milliseconds: 200),
        opacity: dim ? 0.55 : 1,
        child: Container(
          height: 56,
          decoration: BoxDecoration(
            color: AuthKit.white,
            borderRadius: BorderRadius.circular(AppRadii.lg + 4),
            boxShadow: const [BoxShadow(color: Color(0x558B5CF6), blurRadius: 26, spreadRadius: 1)],
          ),
          child: Center(
            child: busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: AuthKit.ink))
                : Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(label, style: AppText.b1Medium.copyWith(color: AuthKit.ink)),
                      const SizedBox(width: 10),
                      const Icon(Icons.arrow_forward_rounded, size: 22, color: AuthKit.ink),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

/// "Continue with Google / Facebook": a glass button, or a solid one when [fill] is given.
class AuthSocialButton extends StatelessWidget {
  const AuthSocialButton({super.key, required this.label, required this.svg, required this.onTap, this.fill});

  final String label;
  final String svg;
  final VoidCallback onTap;
  final Color? fill;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        height: 54,
        decoration: BoxDecoration(
          color: fill ?? const Color(0x14FFFFFF),
          borderRadius: BorderRadius.circular(AppRadii.lg + 4),
          border: Border.all(color: fill == null ? const Color(0x2EFFFFFF) : Colors.transparent),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            SizedBox(width: 24, height: 24, child: SvgPicture.asset(svg, fit: BoxFit.contain)),
            const SizedBox(width: 12),
            Text(label, style: AppText.b1Medium.copyWith(color: AuthKit.white)),
          ],
        ),
      ),
    );
  }
}

/// A line with a word in the middle ("or").
class AuthDivider extends StatelessWidget {
  const AuthDivider({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    const line = Expanded(child: Divider(color: Color(0x26FFFFFF), height: 1));
    return Row(
      children: [
        line,
        Padding(padding: const EdgeInsets.symmetric(horizontal: 14), child: Text(text, style: AppText.b2Regular.copyWith(color: const Color(0x80FFFFFF)))),
        line,
      ],
    );
  }
}

/// The top of a sign-in page: a back arrow, an optional glowing icon, a gradient title and a line under it.
class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key, required this.title, this.subtitle, this.icon, this.onBack, this.titleKey});

  final String title;
  final String? subtitle;
  final IconData? icon;
  final VoidCallback? onBack;
  final Key? titleKey;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (onBack != null)
          GestureDetector(
            key: const ValueKey('onBack'),
            behavior: HitTestBehavior.opaque,
            onTap: onBack,
            child: const SizedBox(width: 44, height: 44, child: Icon(Icons.arrow_back_rounded, size: 24, color: AuthKit.white)),
          )
        else
          const SizedBox(height: 44),
        const SizedBox(height: 8),
        if (icon != null) ...[
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const LinearGradient(colors: [Color(0x558B5CF6), Color(0x33EC4899)], begin: Alignment.topLeft, end: Alignment.bottomRight),
              border: Border.all(color: const Color(0x33FFFFFF)),
              boxShadow: const [BoxShadow(color: Color(0x558B5CF6), blurRadius: 30)],
            ),
            child: Icon(icon, size: 30, color: AuthKit.white),
          ),
          const SizedBox(height: 18),
        ],
        ShaderMask(
          blendMode: BlendMode.srcIn,
          shaderCallback: (rect) => const LinearGradient(colors: [AuthKit.white, AuthKit.lavender, AuthKit.rose], stops: [0.0, 0.65, 1.0]).createShader(rect),
          child: Text(title, key: titleKey, style: AppText.h2Semibold.copyWith(fontSize: 32, fontWeight: FontWeight.w800, color: AuthKit.white, height: 1.15)),
        ),
        if (subtitle != null) ...[
          const SizedBox(height: 8),
          Text(subtitle!, style: AppText.b1Regular.copyWith(color: const Color(0xB3FFFFFF), height: 1.4)),
        ],
      ],
    );
  }
}
