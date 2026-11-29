import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../design/theme.dart';

/// Builds the real map of the Track Order screen: the delivery pin and, while the courier is
/// carrying the order, the courier. Replaceable so widget tests never touch the network.
typedef TrackMapBuilder = Widget Function(BuildContext context, LatLng destination, LatLng? courier);

Widget buildTrackMap(BuildContext context, LatLng destination, LatLng? courier) =>
    TrackMap(destination: destination, courier: courier);

/// OpenStreetMap (no key needed) showing where the order goes and, live, where the courier is.
/// When the courier moves the camera follows so both stay in view.
class TrackMap extends StatefulWidget {
  const TrackMap({super.key, required this.destination, this.courier});

  final LatLng destination;
  final LatLng? courier;

  @override
  State<TrackMap> createState() => _TrackMapState();
}

class _TrackMapState extends State<TrackMap> {
  final MapController _controller = MapController();
  bool _ready = false;

  @override
  void didUpdateWidget(TrackMap old) {
    super.didUpdateWidget(old);
    if (old.courier != widget.courier || old.destination != widget.destination) _frame();
  }

  /// Moves the camera so the pin and the courier are both on screen (just the pin when there is no courier).
  void _frame() {
    if (!_ready) return;
    final courier = widget.courier;
    if (courier == null) {
      _controller.move(widget.destination, 15);
      return;
    }
    _controller.fitCamera(
      CameraFit.bounds(
        bounds: LatLngBounds(widget.destination, courier),
        padding: const EdgeInsets.fromLTRB(56, 56, 56, 72),
        maxZoom: 17,
      ),
    );
  }

  Widget _dot(Widget icon, {required Color fill, required Color ring, double ringWidth = 0}) {
    return Container(
      decoration: BoxDecoration(
        color: fill,
        shape: BoxShape.circle,
        border: ringWidth == 0 ? null : Border.all(color: ring, width: ringWidth),
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
      ),
      child: Center(child: icon),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ink = themed(AppColors.primary900);
    final white = themed(AppColors.primary0);
    final courier = widget.courier;
    return FlutterMap(
      key: const ValueKey('track-live-map'),
      mapController: _controller,
      options: MapOptions(
        initialCenter: widget.destination,
        initialZoom: 15,
        interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
        onMapReady: () {
          _ready = true;
          _frame();
        },
      ),
      children: [
        TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          userAgentPackageName: 'com.elyvori.shop',
        ),
        MarkerLayer(
          markers: [
            Marker(
              point: widget.destination,
              width: 40,
              height: 40,
              child: _dot(Icon(Icons.location_on_rounded, size: 22, color: white), fill: ink, ring: white, ringWidth: 2),
            ),
            if (courier != null)
              Marker(
                point: courier,
                width: 46,
                height: 46,
                child: _dot(
                  Icon(Icons.local_shipping_rounded, size: 24, color: ink),
                  fill: white,
                  ring: ink,
                  ringWidth: 2.5,
                ),
              ),
          ],
        ),
      ],
    );
  }
}
