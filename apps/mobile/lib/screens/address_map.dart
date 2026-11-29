import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

/// Where the map starts when nothing else is known (Hebron).
const LatLng defaultMapCenter = LatLng(31.5326, 35.0998);

/// Draws the map of the New Address screen. The map area of the design is 390 x 562 with the
/// pin at (195, 111): the map is moved so its centre sits under that pin, and [onCenterChanged]
/// is called with the point under the pin every time the user drags or zooms the map.
typedef AddressMapBuilder =
    Widget Function(
      BuildContext context,
      LatLng center,
      ValueChanged<LatLng> onCenterChanged,
    );

/// The live map (OpenStreetMap tiles, no key needed). The design draws the pin itself, over the
/// map, so the map only has to be placed so its centre sits under that pin.
Widget buildAddressMap(
  BuildContext context,
  LatLng center,
  ValueChanged<LatLng> onCenterChanged,
) {
  const pinY = 111.0;
  const mapHeight = 562.0;
  return Stack(
    clipBehavior: Clip.hardEdge,
    children: [
      Positioned(
        left: 0,
        top: pinY - mapHeight / 2,
        width: 390,
        height: mapHeight,
        child: FlutterMap(
          key: const ValueKey('address-map'),
          options: MapOptions(
            initialCenter: center,
            initialZoom: 15,
            interactionOptions: const InteractionOptions(
              flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
            ),
            onPositionChanged: (position, hasGesture) {
              final point = position.center;
              if (hasGesture && point != null) onCenterChanged(point);
            },
          ),
          children: [
            TileLayer(
              urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
              userAgentPackageName: 'com.elyvori.shop',
            ),
          ],
        ),
      ),
    ],
  );
}

/// Turns a point of the map into a street address ("Main St, Hebron, ..."), or null when
/// it cannot be found. Replaceable so tests never touch the network.
typedef ReverseGeocoder = Future<String?> Function(double latitude, double longitude);

Future<String?> reverseGeocode(double latitude, double longitude) async {
  try {
    final uri = Uri.https('nominatim.openstreetmap.org', '/reverse', {
      'format': 'jsonv2',
      'lat': '$latitude',
      'lon': '$longitude',
      'accept-language': 'en',
    });
    final response = await http
        .get(uri, headers: const {'accept': 'application/json'})
        .timeout(const Duration(seconds: 6));
    if (response.statusCode != 200) return null;
    final data = jsonDecode(response.body);
    if (data is Map<String, dynamic>) {
      final name = data['display_name'];
      if (name is String && name.trim().isNotEmpty) return name.trim();
    }
    return null;
  } catch (_) {
    return null;
  }
}
