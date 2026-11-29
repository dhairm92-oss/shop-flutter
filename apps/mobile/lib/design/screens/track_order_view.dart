// Hand-written from the Figma frame "My Orders - Ongoing - Track Order" (measured on the 390 x 844 frame):
// the map with the route on top, the Order Status sheet with its four steps and the courier at the bottom.
// Behaviour (which step the order is on, the buttons) lives in TrackOrderScreen.
// ignore_for_file: type=lint
import 'dart:math' as math;

import 'package:flutter/material.dart';
import '../../screens/account_backdrop.dart';

import 'package:flutter_svg/flutter_svg.dart';

import '../theme.dart';
import '../bell_badge.dart';
import 'orders_canvas.dart';
import '../../core/localization/tr_text.dart';

/// One step of the order: Packing, Picked, In Transit, Delivered.
class TrackStep {
  const TrackStep({required this.title, required this.subtitle, required this.done});

  final String title;
  final String subtitle;

  /// The order has reached this step (a filled dot); false = an empty dot.
  final bool done;
}

class TrackOrderView extends StatelessWidget {
  const TrackOrderView({
    super.key,
    this.title = 'Track Order',
    this.sheetTitle = 'Order Status',
    required this.steps,
    this.courierName = 'Jacob Jones',
    this.courierRole = 'Delivery Guy',
    this.courierPhoto = '',
    this.truckAt,
    this.liveMap,
    this.onBack,
    this.onBell,
    this.onClose,
    this.onCall,
  });

  final String title;
  final String sheetTitle;

  /// The four steps, top to bottom.
  final List<TrackStep> steps;
  final String courierName;
  final String courierRole;

  /// A photo of the courier; empty shows the courier's initials in a round badge.
  final String courierPhoto;

  /// Where the truck is on the route, 0 (start) to 1 (the pin); null hides the truck.
  final double? truckAt;

  /// The real map (OpenStreetMap) with the delivery pin and the courier; null draws the sketch map.
  final Widget? liveMap;
  final VoidCallback? onBack;
  final VoidCallback? onBell;
  final VoidCallback? onClose;
  final VoidCallback? onCall;

  /// The route on the map, in canvas coordinates: from the start to the pin.
  static const List<Offset> route = <Offset>[
    Offset(144, 350),
    Offset(102, 350),
    Offset(98, 318),
    Offset(102, 230),
    Offset(186, 230),
    Offset(303, 230),
    Offset(303, 177),
    Offset(338, 177),
  ];

  /// The point at [t] (0 to 1) of the route's length.
  static Offset pointAt(double t) {
    final lengths = <double>[
      for (var i = 0; i < route.length - 1; i++) (route[i + 1] - route[i]).distance,
    ];
    var left = lengths.fold<double>(0, (a, b) => a + b) * t.clamp(0.0, 1.0);
    for (var i = 0; i < lengths.length; i++) {
      if (left <= lengths[i] || i == lengths.length - 1) {
        final f = lengths[i] == 0 ? 0.0 : math.min(1.0, left / lengths[i]);
        return Offset.lerp(route[i], route[i + 1], f)!;
      }
      left -= lengths[i];
    }
    return route.last;
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary400);
    final line = themed(AppColors.primary100);
    final white = themed(AppColors.primary0);
    final truck = truckAt == null ? null : pointAt(truckAt!);

    Widget marker(Offset c, double d, Widget child, {Color? fill, Border? border}) => Positioned(
      left: c.dx - d / 2,
      top: c.dy - d / 2,
      width: d,
      height: d,
      child: Container(
        decoration: BoxDecoration(color: fill ?? ink, shape: BoxShape.circle, border: border),
        child: Center(child: child),
      ),
    );

    return OrdersCanvas(
      backdrop: const AccountBackdrop(),
      children: [
        // the map: the real one when the address has a pin, else the sketch
        if (liveMap != null)
          PositionedDirectional(start: 0, top: 111, width: 390, height: 320, child: liveMap!)
        else
          ...[        PositionedDirectional(
          start: 0,
          top: 111,
          width: 390,
          height: 320,
          child: CustomPaint(
            key: const ValueKey('track-map'),
            painter: _MapPainter(
              background: themed(const Color(0xFFF6F6F5)),
              block: themed(const Color(0xFFEBEBEA)),
              road: themed(AppColors.primary0),
              route: ink,
            ),
          ),
        ),
        // the pin and the start of the route, with their soft halos
        for (final end in <Offset>[route.first, route.last])
          Positioned(
            left: end.dx - 23,
            top: end.dy - 23,
            width: 46,
            height: 46,
            child: Container(decoration: BoxDecoration(color: ink.withOpacity(0.12), shape: BoxShape.circle)),
          ),
        marker(route.last, 34, Icon(Icons.location_on_rounded, size: 18, color: white)),
        marker(route.first, 34, Icon(Icons.local_shipping_rounded, size: 17, color: white)),
        if (truck != null)
          marker(
            truck,
            46,
            Icon(Icons.local_shipping_rounded, size: 24, color: ink),
            fill: white,
            border: Border.all(color: ink, width: 2.5),
          ),
          ],

        // the header on white
        PositionedDirectional(start: 0, top: 0, width: 390, height: 111, child: Container(color: white)),
        PositionedDirectional(
          start: 0,
          top: 61,
          width: 390,
          height: 28,
          child: IgnorePointer(
            child: Center(child: TrText(title, style: AppText.h4Semibold.copyWith(color: ink))),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('track-back'),
            behavior: HitTestBehavior.opaque,
            onTap: onBack,
            child: SvgPicture.asset('assets/figma/mycart-arrow-44b362.svg', matchTextDirection: true, fit: BoxFit.contain),
          ),
        ),
        PositionedDirectional(
          start: 342,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('track-bell'),
            behavior: HitTestBehavior.opaque,
            onTap: onBell,
            child: BellBadge(child: SvgPicture.asset('assets/figma/mycart-bell-02f9b1.svg', fit: BoxFit.contain)),
          ),
        ),

        // the Order Status sheet
        PositionedDirectional(
          start: 0,
          top: 417,
          width: 390,
          height: 427,
          child: Container(
            key: const ValueKey('track-sheet'),
            decoration: BoxDecoration(
              color: white,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            ),
            child: Stack(
              children: [
                PositionedDirectional(
                  start: 163,
                  top: 9,
                  width: 64,
                  height: 5,
                  child: Container(decoration: BoxDecoration(color: line, borderRadius: BorderRadius.circular(3))),
                ),
                PositionedDirectional(
                  start: 24,
                  top: 30,
                  child: TrText(sheetTitle, style: AppText.h4Semibold.copyWith(color: ink)),
                ),
                PositionedDirectional(
                  start: 341,
                  top: 30,
                  width: 24,
                  height: 24,
                  child: GestureDetector(
                    key: const ValueKey('track-close'),
                    behavior: HitTestBehavior.opaque,
                    onTap: onClose,
                    child: SvgPicture.asset('assets/figma/newaddress-cancel-0a7590.svg', fit: BoxFit.contain),
                  ),
                ),
                PositionedDirectional(start: 24, top: 70, width: 342, height: 1, child: Container(color: line)),
                for (var k = 0; k < steps.length; k++) ..._step(k, ink, grey, white),
                PositionedDirectional(start: 24, top: 333, width: 342, height: 1, child: Container(color: line)),
                // the courier
                PositionedDirectional(
                  start: 24,
                  top: 350,
                  width: 48,
                  height: 48,
                  child: ClipOval(
                    key: const ValueKey('track-courier-photo'),
                    child: courierPhoto.isNotEmpty
                        ? Image.network(courierPhoto, fit: BoxFit.cover, errorBuilder: (_, __, ___) => _initials(ink, white))
                        : _initials(ink, white),
                  ),
                ),
                PositionedDirectional(
                  start: 84,
                  top: 352,
                  width: 200,
                  child: TrText(
                    courierName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.b1Semibold.copyWith(color: ink),
                  ),
                ),
                PositionedDirectional(
                  start: 84,
                  top: 376,
                  width: 200,
                  child: TrText(
                    courierRole,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.b2Regular.copyWith(color: grey),
                  ),
                ),
                PositionedDirectional(
                  start: 318,
                  top: 350,
                  width: 48,
                  height: 48,
                  child: GestureDetector(
                    key: const ValueKey('track-call'),
                    behavior: HitTestBehavior.opaque,
                    onTap: onCall,
                    child: Container(
                      decoration: BoxDecoration(color: line, shape: BoxShape.circle),
                      child: Center(child: SvgPicture.string(_phoneSvg(ink), width: 22, height: 22)),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _initials(Color ink, Color white) {
    final parts = courierName.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
    final text = parts.isEmpty ? '?' : parts.take(2).map((w) => String.fromCharCode(w.runes.first)).join().toUpperCase();
    return Container(
      color: ink,
      alignment: Alignment.center,
      child: TrText(text, style: AppText.b1Semibold.copyWith(color: white, height: 1.2)),
    );
  }

  static String _phoneSvg(Color c) {
    final hex = '#${(c.value & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
        '<path d="M21 16.5v3a1.8 1.8 0 0 1-2 1.8A17.8 17.8 0 0 1 3 5.2 1.8 1.8 0 0 1 4.8 3.2h3a1.8 1.8 0 0 1 1.8 1.5c.1.9.4 1.8.7 2.6a1.8 1.8 0 0 1-.4 1.9L8.6 10.4a14.4 14.4 0 0 0 5 5l1.2-1.3a1.8 1.8 0 0 1 1.9-.4c.8.3 1.7.6 2.600.7A1.8 1.8 0 0 1 21 16.500z" stroke="$hex" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /// One step of the timeline: the dot, the dashed line down to the next dot, the title and its line.
  List<Widget> _step(int k, Color ink, Color grey, Color white) {
    final step = steps[k];
    final top = 86.0 + 63.5 * k;
    final last = k == steps.length - 1;
    final lineColor = step.done && steps[k + (last ? 0 : 1)].done ? ink : themed(AppColors.primary200);
    return [
      if (!last)
        PositionedDirectional(
          start: 38,
          top: top + 23,
          width: 2,
          height: 63.5 - 26,
          child: CustomPaint(painter: _DashedLine(lineColor)),
        ),
      PositionedDirectional(
        start: 29,
        top: top,
        width: 20,
        height: 20,
        child: Container(
          key: ValueKey('track-dot-$k'),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: white,
            border: Border.all(color: step.done ? ink : themed(AppColors.primary200), width: 2),
          ),
          child: step.done
              ? Center(
                  child: Container(width: 10, height: 10, decoration: BoxDecoration(color: ink, shape: BoxShape.circle)),
                )
              : null,
        ),
      ),
      PositionedDirectional(
        start: 57,
        top: top,
        width: 300,
        child: TrText(step.title, style: AppText.b2Semibold.copyWith(color: ink)),
      ),
      PositionedDirectional(
        start: 57,
        top: top + 23,
        width: 300,
        child: TrText(
          step.subtitle,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppText.b3Regular.copyWith(color: grey),
        ),
      ),
    ];
  }
}

/// A vertical dashed line.
class _DashedLine extends CustomPainter {
  _DashedLine(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    var y = 0.0;
    while (y < size.height) {
      canvas.drawLine(Offset(size.width / 2, y), Offset(size.width / 2, math.min(y + 4, size.height)), paint);
      y += 7;
    }
  }

  @override
  bool shouldRepaint(_DashedLine old) => old.color != color;
}

/// The grey map with its blocks and white roads, and the black route (the map starts at y = 111).
class _MapPainter extends CustomPainter {
  _MapPainter({required this.background, required this.block, required this.road, required this.route});

  final Color background;
  final Color block;
  final Color road;
  final Color route;

  static const double _top = 111;

  /// The blocks (houses): left, top, width, height in canvas coordinates, and a tilt in degrees.
  static const List<List<double>> _blocks = <List<double>>[
    [8, 118, 30, 26, 14],
    [66, 170, 40, 24, -16],
    [150, 182, 38, 26, 6],
    [60, 140, 22, 16, 0],
    [190, 150, 26, 22, 0],
    [14, 236, 24, 20, 0],
    [14, 292, 24, 22, 0],
    [60, 245, 24, 38, 0],
    [60, 292, 22, 24, 0],
    [138, 252, 30, 20, 0],
    [176, 252, 28, 22, 0],
    [222, 252, 32, 20, 0],
    [264, 252, 30, 22, 0],
    [310, 252, 36, 22, 0],
    [350, 250, 40, 22, 0],
    [186, 300, 24, 28, 20],
    [100, 340, 26, 26, 0],
    [14, 352, 28, 24, 0],
    [244, 322, 28, 24, -26],
    [286, 296, 28, 34, 18],
    [330, 300, 40, 24, 0],
    [300, 188, 34, 22, 0],
    [348, 194, 30, 26, 0],
    [330, 126, 26, 20, 0],
    [268, 126, 36, 14, 0],
  ];

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.translate(0, -_top);
    canvas.drawRect(Rect.fromLTWH(0, _top, 390, 320), Paint()..color = background);

    final blockPaint = Paint()..color = block;
    for (final b in _blocks) {
      canvas.save();
      canvas.translate(b[0] + b[2] / 2, b[1] + b[3] / 2);
      canvas.rotate(b[4] * math.pi / 180);
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: b[2], height: b[3]), const Radius.circular(3)),
        blockPaint,
      );
      canvas.restore();
    }

    // roads
    final roadPaint = Paint()
      ..color = road
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    roadPaint.strokeWidth = 8;
    canvas.drawLine(const Offset(0, 226), const Offset(390, 226), roadPaint);
    roadPaint.strokeWidth = 6;
    canvas.drawLine(const Offset(312, 111), const Offset(312, 226), roadPaint);
    canvas.drawLine(const Offset(0, 395), const Offset(300, 395), roadPaint);
    roadPaint.strokeWidth = 5;
    canvas.drawLine(const Offset(120, 360), const Offset(134, 431), roadPaint);
    canvas.drawLine(const Offset(300, 395), const Offset(340, 420), roadPaint);

    // the route
    final path = Path()..moveTo(TrackOrderView.route.first.dx, TrackOrderView.route.first.dy);
    for (final p in TrackOrderView.route.skip(1)) {
      path.lineTo(p.dx, p.dy);
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = route
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(_MapPainter old) =>
      old.background != background || old.block != block || old.road != road || old.route != route;
}
