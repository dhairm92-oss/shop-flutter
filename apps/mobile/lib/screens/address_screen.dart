import 'package:flutter/material.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/address_view.dart';
import '../services/api_client.dart';
import 'address_map.dart';
import 'new_address_screen.dart';
import 'saved_items_screen.dart' show openNotifications;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The Address screen. Its look comes from Figma (AddressView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
///
/// It shows the saved addresses of this device (never the Figma samples): the default one on
/// top, the others below, and a radio to choose one. "Apply" either returns the chosen address
/// (when [pick] is true, e.g. from Checkout) or makes it the default; "Add New Address" opens
/// the New Address screen.
class AddressScreen extends StatefulWidget {
  const AddressScreen({
    super.key,
    this.apiClient,
    this.pick = false,
    this.selectedId,
    this.mapBuilder = buildAddressMap,
  });

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  /// True when the screen was opened to choose a delivery address: Apply then closes with it.
  final bool pick;

  /// The address that starts selected (the default one when null).
  final String? selectedId;

  /// The map of the New Address screen (replaceable so tests need no map tiles).
  final AddressMapBuilder mapBuilder;

  @override
  State<AddressScreen> createState() => _AddressScreenState();
}

class _AddressScreenState extends State<AddressScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  /// The saved addresses, the default first; null while they load.
  List<StoreAddress>? _addresses;
  String? _selectedId;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _selectedId = widget.selectedId;
    _load();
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

  Future<void> _load({String? select}) async {
    try {
      final list = await _api.listStoreAddresses();
      if (!mounted) return;
      setState(() {
        _addresses = list;
        if (select != null) _selectedId = select;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _addresses = const <StoreAddress>[]);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// The address whose radio is on: the chosen one, else the default (the first).
  StoreAddress? _chosen() {
    final list = _addresses;
    if (list == null || list.isEmpty) return null;
    final id = _selectedId;
    if (id != null) {
      for (final address in list) {
        if (address.id == id) return address;
      }
    }
    return list.first;
  }

  /// -1 for the first card, otherwise the index in the list below it.
  int _selectedIndex() {
    final list = _addresses;
    final chosen = _chosen();
    if (list == null || chosen == null) return -1;
    final at = list.indexOf(chosen);
    return at <= 0 ? -1 : at - 1;
  }

  void _select(int below) {
    final list = _addresses;
    if (list == null) return;
    final at = below + 1;
    if (at < 0 || at >= list.length) return;
    setState(() => _selectedId = list[at].id);
  }

  Future<void> _apply() async {
    final chosen = _chosen();
    if (chosen == null) {
      AppFeedback.info(
        context,
        say(
          context,
          en: 'Add an address first',
          ar: 'أضف عنواناً أولاً',
        ),
      );
      return;
    }
    if (widget.pick) {
      Navigator.of(context).pop(chosen);
      return;
    }
    if (_busy) return;
    _busy = true;
    try {
      if (!chosen.isDefault) await _api.setDefaultStoreAddress(chosen.id);
      if (!mounted) return;
      AppFeedback.success(
        context,
        say(
          context,
          en: 'Default address updated',
          ar: 'تم تحديث العنوان الافتراضي',
        ),
      );
      goBack(context, fallback: DesignRoutes.homepage);
    } catch (error) {
      if (!mounted) return;
      AppFeedback.error(context, _messageOf(error));
    } finally {
      _busy = false;
    }
  }

  Future<void> _addNew() async {
    final saved = await Navigator.of(context).push<StoreAddress>(
      MaterialPageRoute<StoreAddress>(
        builder: (_) =>
            NewAddressScreen(apiClient: _api, mapBuilder: widget.mapBuilder),
      ),
    );
    if (!mounted) return;
    await _load(select: saved?.id);
  }

  @override
  Widget build(BuildContext context) {
    final list = _addresses;
    final first = (list != null && list.isNotEmpty) ? list.first : null;
    final others = (list != null && list.length > 1)
        ? list.sublist(1)
        : const <StoreAddress>[];
    return AddressView(
      addressText: say(context, en: 'Address', ar: 'العنوان'),
      savedAddressText: say(context, en: 'Saved Address', ar: 'العناوين المحفوظة'),
      // empty texts while loading, so the Figma sample address never shows
      homeText: first?.title ??
          (list == null
              ? ''
              : say(context, en: 'No saved address', ar: 'لا يوجد عنوان محفوظ')),
      v925SChugachText: first?.fullAddress ??
          (list == null
              ? ''
              : say(
                  context,
                  en: 'Tap Add New Address below',
                  ar: 'اضغط إضافة عنوان جديد بالأسفل',
                )),
      address: [
        for (final address in others)
          AddressAddressItem(discount: address.title, subtitle: address.fullAddress),
      ],
      selectedAddress: _selectedIndex(),
      onRadio: () => setState(() => _selectedId = first?.id),
      onAddressTap: _select,
      onAddressAction: (index, action) {
        if (action == 'radio') _select(index);
      },
      onApply: _apply,
      onAddNewAddress: _addNew,
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      onBell: () => openNotifications(context),
    );
  }
}
