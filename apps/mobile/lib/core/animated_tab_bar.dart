import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../design/feedback.dart';
import '../design/theme.dart';

/// The five tabs of the bottom bar, in the order of the Figma design.
enum AppTab { home, search, saved, cart, account }

/// The bottom bar of the app (Home, Search, Saved, Cart, Account) drawn like the Figma bar, with motion:
///  * a dark pill slides to the tapped tab and stretches while it travels (it leads with its head and
///    its tail catches up), like a drop of liquid;
///  * the tapped icon dips under the finger, springs up and the tab rises a little;
///  * a ring pulses out from the icon and fades;
///  * the label and the icon change colour smoothly, and the phone gives a light tick.
///
/// The bar shows the motion first and calls [onTap] after [settle], so the screen change never
/// cuts the animation. It returns to [selected] a moment later (a tab that only says "Coming soon"
/// does not move the screen, so the pill slides back).
class AnimatedTabBar extends StatefulWidget {
  const AnimatedTabBar({
    super.key,
    required this.selected,
    required this.onTap,
    this.settle = const Duration(milliseconds: 230),
    this.returnAfter = const Duration(milliseconds: 650),
  });

  /// The tab of the screen the bar is on.
  final AppTab selected;

  /// A tab was tapped (after the motion).
  final ValueChanged<AppTab> onTap;

  /// How long the motion plays before [onTap] runs.
  final Duration settle;

  /// How long the pill stays on a tapped tab before it slides back to [selected].
  final Duration returnAfter;

  @override
  State<AnimatedTabBar> createState() => _AnimatedTabBarState();
}

class _AnimatedTabBarState extends State<AnimatedTabBar> with TickerProviderStateMixin {
  static const double _barHeight = 86.0;
  static const double _sidePad = 24.0;
  static const double _pillWidth = 22.0;

  static const Map<AppTab, String> _icons = <AppTab, String>{
    AppTab.home: 'assets/figma/homepage-home-f21969.svg',
    AppTab.search: 'assets/figma/homepage-search-f726cf.svg',
    AppTab.saved: 'assets/figma/homepage-heart-77f9b1.svg',
    AppTab.cart: 'assets/figma/homepage-cart-0f2324.svg',
    AppTab.account: 'assets/figma/homepage-user-174cf5.svg',
  };

  late final AnimationController _slide = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 520),
  );
  late final AnimationController _pop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 520),
  );

  /// The tab the pill is on (or travelling to).
  late AppTab _active = widget.selected;
  AppTab _from = AppTab.home;
  AppTab? _down;
  AppTab? _popped;
  int _token = 0;

  @override
  void initState() {
    super.initState();
    _from = widget.selected;
    _slide.value = 1.0;
    _pop.value = 1.0;
  }

  @override
  void didUpdateWidget(AnimatedTabBar old) {
    super.didUpdateWidget(old);
    if (old.selected != widget.selected) _moveTo(widget.selected);
  }

  @override
  void dispose() {
    _slide.dispose();
    _pop.dispose();
    super.dispose();
  }

  void _moveTo(AppTab tab) {
    if (tab == _active) return;
    _from = _active;
    _active = tab;
    _slide.forward(from: 0.0);
  }

  Future<void> _tap(AppTab tab) async {
    final token = ++_token;
    HapticFeedback.selectionClick();
    setState(() {
      _down = null;
      _popped = tab;
    });
    _pop.forward(from: 0.0);
    _moveTo(tab);
    await Future<void>.delayed(widget.settle);
    if (!mounted || token != _token) return;
    widget.onTap(tab);
    await Future<void>.delayed(widget.returnAfter);
    if (!mounted || token != _token) return;
    _moveTo(widget.selected);
  }

  /// The pill's left and right edge for the slide at progress [t]: the head leads, the tail follows.
  (double, double) _pillEdges(double slot, double t) {
    double centre(AppTab tab) => _sidePad + slot * (tab.index + 0.5);
    final from = centre(_from);
    final to = centre(_active);
    final head = from + (to - from) * Curves.easeOutCubic.transform(t);
    final tailT = ((t - 0.14) / 0.86).clamp(0.0, 1.0);
    final tail = from + (to - from) * Curves.easeInOutCubic.transform(tailT);
    final left = math.min(head, tail) - _pillWidth / 2;
    final right = math.max(head, tail) + _pillWidth / 2;
    return (left, right);
  }

  String _label(BuildContext context, AppTab tab) {
    switch (tab) {
      case AppTab.home:
        return say(context, en: 'Home', ar: 'الرئيسية');
      case AppTab.search:
        return say(context, en: 'Search', ar: 'البحث');
      case AppTab.saved:
        return say(context, en: 'Saved', ar: 'المحفوظات');
      case AppTab.cart:
        return say(context, en: 'Cart', ar: 'السلة');
      case AppTab.account:
        return say(context, en: 'Account', ar: 'الحساب');
    }
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary400);
    // the bar keeps the order of the design (Home on the left) in every language
    return Directionality(
      textDirection: TextDirection.ltr,
      child: Container(
      height: _barHeight,
      color: themed(AppColors.primary0),
      child: LayoutBuilder(
        builder: (context, box) {
          final slot = (box.maxWidth - _sidePad * 2) / AppTab.values.length;
          return Stack(
            clipBehavior: Clip.none,
            children: [
              // the sliding pill at the top edge of the bar
              AnimatedBuilder(
                animation: _slide,
                builder: (context, _) {
                  final (left, right) = _pillEdges(slot, _slide.value);
                  return Positioned(
                    left: left,
                    width: right - left,
                    top: 0.0,
                    height: 3.0,
                    child: DecoratedBox(
                      key: const ValueKey('tab-indicator'),
                      decoration: BoxDecoration(
                        color: ink,
                        borderRadius: BorderRadius.circular(3.0),
                      ),
                    ),
                  );
                },
              ),
              for (final tab in AppTab.values)
                Positioned(
                  left: _sidePad + slot * tab.index,
                  width: slot,
                  top: 0.0,
                  height: _barHeight,
                  child: _TabButton(
                    key: ValueKey('tab-${tab.name}'),
                    label: _label(context, tab),
                    icon: _icons[tab]!,
                    active: _active == tab,
                    pressed: _down == tab,
                    pop: _popped == tab ? _pop : null,
                    ink: ink,
                    grey: grey,
                    onDown: () => setState(() => _down = tab),
                    onCancel: () => setState(() => _down = null),
                    onTap: () => _tap(tab),
                  ),
                ),
            ],
          );
        },
      ),
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    super.key,
    required this.label,
    required this.icon,
    required this.active,
    required this.pressed,
    required this.pop,
    required this.ink,
    required this.grey,
    required this.onDown,
    required this.onCancel,
    required this.onTap,
  });

  final String label;
  final String icon;
  final bool active;
  final bool pressed;

  /// Plays 0 to 1 right after this tab was tapped (null when it was not the tapped one).
  final Animation<double>? pop;
  final Color ink;
  final Color grey;
  final VoidCallback onDown;
  final VoidCallback onCancel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: active,
      label: label,
      child: ExcludeSemantics(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) => onDown(),
          onTapCancel: onCancel,
          onTap: onTap,
          child: TweenAnimationBuilder<double>(
            tween: Tween<double>(end: active ? 1.0 : 0.0),
            duration: const Duration(milliseconds: 320),
            curve: Curves.easeOutBack,
            builder: (context, raw, _) {
              final a = raw.clamp(0.0, 1.0);
              final color = Color.lerp(grey, ink, a)!;
              return AnimatedBuilder(
                animation: pop ?? const AlwaysStoppedAnimation<double>(1.0),
                builder: (context, _) {
                  final t = pop?.value ?? 1.0;
                  // a spring on the icon: dips, overshoots, settles
                  final bounce = 1.0 + 0.24 * math.sin(math.pi * t) * (1.0 - 0.55 * t);
                  return Padding(
                    padding: const EdgeInsets.only(top: 16.0),
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: Transform.translate(
                        offset: Offset(0.0, -3.0 * raw),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            AnimatedScale(
                              scale: pressed ? 0.84 : 1.0,
                              duration: const Duration(milliseconds: 110),
                              curve: Curves.easeOut,
                              child: SizedBox(
                                width: 44.0,
                                height: 24.0,
                                child: Stack(
                                  alignment: Alignment.center,
                                  clipBehavior: Clip.none,
                                  children: [
                                    if (pop != null && t < 1.0)
                                      CustomPaint(
                                        key: const ValueKey('tab-ring'),
                                        size: const Size(44.0, 24.0),
                                        painter: _RingPainter(progress: t, color: ink),
                                      ),
                                    Transform.scale(
                                      scale: bounce,
                                      child: SvgPicture.asset(
                                        icon,
                                        width: 24.0,
                                        height: 24.0,
                                        fit: BoxFit.contain,
                                        colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            Text(
                              label,
                              style: AppText.b3Medium.copyWith(color: color).copyWith(height: 1.42),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }
}

/// A ring that grows out of the icon and fades.
class _RingPainter extends CustomPainter {
  _RingPainter({required this.progress, required this.color});

  final double progress;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final eased = Curves.easeOutCubic.transform(progress);
    final radius = 9.0 + 16.0 * eased;
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2 * (1.0 - eased) + 0.4
      ..color = color.withAlpha((255 * 0.28 * (1.0 - eased)).round());
    canvas.drawCircle(size.center(Offset.zero), radius, paint);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.progress != progress || old.color != color;
}
