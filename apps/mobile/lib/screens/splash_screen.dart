import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../services/session_store.dart';

/// The Splash screen, built by hand (a design sync never rewrites this file). The flowing lines are drawn
/// edge to edge and fade out at both sides, so they look the same in Arabic and English (the old picture of the
/// curves was placed from the "start" side and was cut off when the app turned right to left). The logo rises
/// out of a soft glow and breathes; the lines drift slowly. After 5 seconds it goes on: Home when someone is
/// already signed in on this phone, else Onboarding.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  static const Color _ink = Color(0xFF111114);

  Timer? _timer;
  bool _signedIn = false;
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 8))..repeat();

  @override
  void initState() {
    super.initState();
    // read in the background: someone already signed in on this phone goes straight to the shop
    SessionStore.isSignedIn().then((value) => _signedIn = value);
    _timer = Timer(const Duration(seconds: 5), _navigateToOnboarding);
  }

  void _navigateToOnboarding() {
    if (!mounted) return;
    Navigator.pushReplacementNamed(context, _signedIn ? DesignRoutes.homepage : DesignRoutes.onboarding);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const white = Color(0xFFFFFFFF);
    return Scaffold(
      backgroundColor: _ink,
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
          // the flowing lines (they never touch the Directionality, so they are the same in both languages)
          Positioned.fill(child: CustomPaint(painter: _WavesPainter(_c))),
          // the glow behind the logo
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(center: Alignment(0, -0.1), radius: 0.62, colors: [Color(0x388B5CF6), Color(0x008B5CF6)]),
              ),
            ),
          ),
          Align(
            alignment: const Alignment(0, -0.12),
            child: TweenAnimationBuilder<double>(
              tween: Tween<double>(begin: 0, end: 1),
              duration: const Duration(milliseconds: 1100),
              curve: Curves.easeOutCubic,
              builder: (context, v, child) => Opacity(
                opacity: v,
                child: Transform.translate(offset: Offset(0, (1 - v) * 22), child: Transform.scale(scale: 0.88 + 0.12 * v, child: child)),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  AnimatedBuilder(
                    animation: _c,
                    builder: (context, child) => Transform.scale(scale: 1 + 0.025 * math.sin(_c.value * 2 * math.pi * 2), child: child),
                    child: SizedBox(
                      width: 134,
                      height: 133,
                      child: SvgPicture.asset('assets/figma/splash-vector-94857d.svg', fit: BoxFit.contain),
                    ),
                  ),
                  const SizedBox(height: 28),
                  Text(
                    say(context, en: 'Modern Fashion Store', ar: 'متجر الأزياء العصري'),
                    key: const ValueKey('splash-name'),
                    style: AppText.b1Medium.copyWith(color: const Color(0xD9FFFFFF), letterSpacing: Localizations.localeOf(context).languageCode == 'ar' ? 0 : 1.2),
                  ),
                ],
              ),
            ),
          ),
          Align(
            alignment: const Alignment(0, 0.72),
            child: SizedBox(
              width: 34,
              height: 34,
              child: CircularProgressIndicator(strokeWidth: 2.5, color: white, backgroundColor: white.withAlpha(40)),
            ),
          ),
        ],
      ),
    );
  }
}

/// Soft flowing lines across the top of the screen, from edge to edge, brightest in the middle and fading to
/// nothing at both sides. [t] (0..1, a full loop) moves them gently.
class _WavesPainter extends CustomPainter {
  _WavesPainter(this.t) : super(repaint: t);

  final Animation<double> t;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..shader = const LinearGradient(
        colors: [Color(0x00FFFFFF), Color(0x40FFFFFF), Color(0x00FFFFFF)],
        stops: [0, 0.5, 1],
      ).createShader(rect);
    final drift = math.sin(t.value * 2 * math.pi);
    for (var i = 0; i < 7; i++) {
      final y0 = size.height * (0.07 + 0.072 * i);
      final amp = 30.0 + i * 7;
      final dir = i.isEven ? 1.0 : -1.0;
      final path = Path()
        ..moveTo(-24, y0)
        ..cubicTo(
          size.width * 0.28, y0 - amp + drift * 16 * dir,
          size.width * 0.68, y0 + amp - drift * 16 * dir,
          size.width + 24, y0 - amp * 0.35 + drift * 9 * dir,
        );
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _WavesPainter oldDelegate) => false;
}
