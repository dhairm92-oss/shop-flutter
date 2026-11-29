import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';

/// The Onboarding screen, built by hand (a design sync never rewrites this file). Like the Figma design, the
/// big headline sits BEHIND the person: the photo is a cut-out, so the head and shoulders cover part of the
/// letters and the picture gets depth. The headline has a soft white-to-lavender gradient and a blurred glow of
/// its own, thin rings echo the curves of the design, and everything arrives with a slow fade. The photo itself
/// is untouched; its soft fringe disappears on the dark backdrop. Arabic and English.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key, this.onGetStarted, this.onLogin});

  /// Defaults: Get Started opens Sign Up, "Log in" opens Login.
  final VoidCallback? onGetStarted;
  final VoidCallback? onLogin;

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> with SingleTickerProviderStateMixin {
  static const Color _ink = Color(0xFF111114);
  static const Color _lavender = Color(0xFFC4B5FD);
  static const Color _rose = Color(0xFFF9A8D4);
  static const double _maxWidth = 480;

  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500))..forward();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.of(context).size;
    final width = size.width < _maxWidth ? size.width : _maxWidth;
    final k = (width / 390).clamp(0.8, 1.2);
    const white = Color(0xFFFFFFFF);
    final headline = say(context, en: 'Define yourself in your unique way.', ar: 'عبّر عن نفسك بأسلوبك الخاص.');
    final headStyle = AppText.h1Semibold.copyWith(fontSize: 46 * k, fontWeight: FontWeight.w800, height: 1.08, color: white);
    final fade = CurvedAnimation(parent: _c, curve: const Interval(0, 0.7, curve: Curves.easeOut));
    final rise = CurvedAnimation(parent: _c, curve: const Interval(0.25, 1, curve: Curves.easeOutCubic));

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
          // a violet glow behind the person and a rose one at the corner
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(center: Alignment(0.2, 0.05), radius: 0.8, colors: [Color(0x388B5CF6), Color(0x008B5CF6)]),
              ),
            ),
          ),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(center: Alignment(-0.9, -0.95), radius: 0.7, colors: [Color(0x26EC4899), Color(0x00EC4899)]),
              ),
            ),
          ),
          Align(
            alignment: Alignment.topCenter,
            child: SizedBox(
              width: width,
              height: size.height,
              child: Stack(
                children: [
                  Positioned.fill(child: CustomPaint(painter: _RingsPainter())),
                  // 1) the headline, behind the person
                  Positioned(
                    left: 24,
                    right: 24,
                    top: size.height * 0.115,
                    child: FadeTransition(
                      opacity: fade,
                      child: AnimatedBuilder(
                        animation: rise,
                        builder: (context, child) => Transform.translate(
                          offset: Offset(0, (1 - rise.value) * 24),
                          child: Transform.scale(scale: 1.05 - 0.05 * rise.value, alignment: Alignment.topCenter, child: child),
                        ),
                        child: Stack(
                          children: [
                            // the glow: a blurred copy under the letters
                            ImageFiltered(
                              imageFilter: ui.ImageFilter.blur(sigmaX: 16, sigmaY: 16),
                              child: Text(headline, style: headStyle.copyWith(color: const Color(0x998B5CF6))),
                            ),
                            ShaderMask(
                              blendMode: BlendMode.srcIn,
                              shaderCallback: (rect) => const LinearGradient(
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                                colors: [white, _lavender, _rose],
                                stops: [0.0, 0.6, 1.0],
                              ).createShader(rect),
                              child: Text(headline, key: const ValueKey('onboarding-title'), style: headStyle),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  // 2) the photo, over the headline
                  Align(
                    alignment: Alignment.bottomCenter,
                    child: FadeTransition(
                      opacity: fade,
                      child: SizedBox(
                        width: width,
                        height: size.height * 0.8,
                        child: Image.asset(
                          'assets/figma/onboarding-image-a0601d.png',
                          key: const ValueKey('onboarding-photo'),
                          fit: BoxFit.cover,
                          alignment: Alignment.topCenter,
                          filterQuality: FilterQuality.medium,
                        ),
                      ),
                    ),
                  ),
                  // 3) melts the photo into the buttons area
                  Align(
                    alignment: Alignment.bottomCenter,
                    child: IgnorePointer(
                      child: Container(
                        height: size.height * 0.4,
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x00111114), Color(0xD9111114), Color(0xFF111114)],
                            stops: [0, 0.62, 1],
                          ),
                        ),
                      ),
                    ),
                  ),
                  // 4) the tag, the line under the picture and the buttons
                  SafeArea(
                    child: FadeTransition(
                      opacity: fade,
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: const Color(0x66C4B5FD)),
                                color: const Color(0x1AC4B5FD),
                              ),
                              child: Text(
                                say(context, en: 'NEW SEASON', ar: 'موسم جديد'),
                                style: AppText.b3Medium.copyWith(color: _lavender, letterSpacing: Localizations.localeOf(context).languageCode == 'ar' ? 0 : 1.6),
                              ),
                            ),
                            const Spacer(),
                            Text(
                              say(context, en: 'Fresh styles, delivered to your door.', ar: 'أحدث الأزياء توصلك لباب بيتك.'),
                              textAlign: TextAlign.center,
                              style: AppText.b2Regular.copyWith(color: const Color(0xCCFFFFFF)),
                            ).wrapCenter(),
                            const SizedBox(height: 16),
                            GestureDetector(
                              key: const ValueKey('onGetStarted'),
                              behavior: HitTestBehavior.opaque,
                              onTap: widget.onGetStarted ?? () => Navigator.of(context).pushNamed(DesignRoutes.signUp),
                              child: Container(
                                height: 56,
                                decoration: BoxDecoration(
                                  color: white,
                                  borderRadius: BorderRadius.circular(AppRadii.lg + 4),
                                  boxShadow: const [BoxShadow(color: Color(0x558B5CF6), blurRadius: 28, spreadRadius: 1)],
                                ),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(say(context, en: 'Get Started', ar: 'ابدأ الآن'), style: AppText.b1Medium.copyWith(color: _ink)),
                                    const SizedBox(width: 10),
                                    const Icon(Icons.arrow_forward_rounded, size: 22, color: _ink),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(height: 8),
                            GestureDetector(
                              key: const ValueKey('onLogin'),
                              behavior: HitTestBehavior.opaque,
                              onTap: widget.onLogin ?? () => Navigator.of(context).pushNamed(DesignRoutes.login),
                              child: SizedBox(
                                height: 48,
                                child: Center(
                                  child: Text.rich(
                                    TextSpan(
                                      style: AppText.b2Regular.copyWith(color: const Color(0xCCFFFFFF)),
                                      children: [
                                        TextSpan(text: say(context, en: 'Already have an account? ', ar: 'عندك حساب؟ ')),
                                        TextSpan(
                                          text: say(context, en: 'Log in', ar: 'سجّل دخول'),
                                          style: AppText.b2Medium.copyWith(color: white, decoration: TextDecoration.underline, decorationColor: white),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

extension on Widget {
  Widget wrapCenter() => Center(child: this);
}

/// Thin rings around the person, like the curves of the design (very faint).
class _RingsPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final c = Offset(size.width * 0.55, size.height * 0.5);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = const Color(0x14FFFFFF);
    for (final r in const [0.4, 0.58, 0.78, 1.0]) {
      canvas.drawCircle(c, size.width * r, paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
