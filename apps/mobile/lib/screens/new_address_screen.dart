import 'dart:async';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/new_address_view.dart';
import '../services/api_client.dart';
import 'address_map.dart';
import 'saved_items_screen.dart' show openNotifications;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The NewAddress screen. Its look comes from Figma (NewAddressView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
///
/// A live map: moving it moves the pin, and the address under the pin fills the "Full Address"
/// field (until the user types there). "Add" saves the address of this device; the screen then
/// shows the success card and closes with the saved [StoreAddress].
class NewAddressScreen extends StatefulWidget {
  const NewAddressScreen({
    super.key,
    this.apiClient,
    this.mapBuilder = buildAddressMap,
    this.reverseGeocoder = reverseGeocode,
    this.initialCenter = defaultMapCenter,
    this.lookupDelay = const Duration(milliseconds: 700),
  });

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  /// Replaceable so tests need no map tiles.
  final AddressMapBuilder mapBuilder;
  final ReverseGeocoder reverseGeocoder;
  final LatLng initialCenter;

  /// How long the map must rest before the address under the pin is looked up.
  final Duration lookupDelay;

  @override
  State<NewAddressScreen> createState() => _NewAddressScreenState();
}

class _NewAddressScreenState extends State<NewAddressScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  final TextEditingController _title = TextEditingController();
  final TextEditingController _full = TextEditingController();

  late LatLng _center = widget.initialCenter;
  bool _makeDefault = false;
  bool _saving = false;
  bool _fullTyped = false;
  int _lookupId = 0;
  Timer? _lookupTimer;

  /// The address once it is saved (the success card shows then).
  StoreAddress? _saved;

  @override
  void dispose() {
    _lookupTimer?.cancel();
    _title.dispose();
    _full.dispose();
    super.dispose();
  }

  String _messageOf(Object error) {
    if (error is ApiException) {
      if (error.isNetworkError) {
        return say(
          context,
          en: 'No internet connection. Please try again.',
          ar: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
        );
      }
      return error.message;
    }
    return say(
      context,
      en: 'Something went wrong. Please try again.',
      ar: 'حدث خطأ ما. حاول مرة أخرى.',
    );
  }

  /// The map moved: remember the point under the pin and, once it rests, look its address up.
  void _onCenterChanged(LatLng point) {
    _center = point;
    _lookupTimer?.cancel();
    _lookupTimer = Timer(widget.lookupDelay, _lookup);
  }

  Future<void> _lookup() async {
    if (_fullTyped) return;
    final id = ++_lookupId;
    final point = _center;
    final found = await widget.reverseGeocoder(point.latitude, point.longitude);
    if (!mounted || found == null || id != _lookupId || _fullTyped) return;
    setState(() => _full.text = found);
  }

  Future<void> _add() async {
    if (_saving) return;
    final title = _title.text.trim();
    final full = _full.text.trim();
    if (title.isEmpty || full.isEmpty) {
      AppFeedback.info(
        context,
        say(
          context,
          en: 'Enter a nickname and the full address',
          ar: 'أدخل اسم العنوان والعنوان الكامل',
        ),
      );
      return;
    }
    setState(() => _saving = true);
    try {
      final saved = await _api.addStoreAddress(
        title: title,
        fullAddress: full,
        latitude: _center.latitude,
        longitude: _center.longitude,
        isDefault: _makeDefault,
      );
      if (!mounted) return;
      setState(() => _saved = saved);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return NewAddressView(
      state: _saved == null ? NewAddressState.normal : NewAddressState.success,
      newAddressText: say(context, en: 'New Address', ar: 'عنوان جديد'),
      fieldController: _title,
      fieldController2: _full,
      onFieldChange2: (_) => _fullTyped = true,
      makeDefault: _makeDefault,
      onMakeThisAsADefaultAddress: () =>
          setState(() => _makeDefault = !_makeDefault),
      mapSlot: widget.mapBuilder(context, _center, _onCenterChanged),
      onAdd: _add,
      onThanks: () => Navigator.of(context).pop(_saved),
      onAddress: () => goBack(context, fallback: DesignRoutes.address),
      onBack: () => goBack(context, fallback: DesignRoutes.address),
      onBell: () => openNotifications(context),
    );
  }
}
