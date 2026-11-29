import 'dart:async';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/search_view.dart';
import '../services/api_client.dart';
import 'saved_items_screen.dart' show comingSoon, openNotifications;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// Where the recent searches are kept on the phone (newest first).
const String recentSearchesKey = 'recent_searches';

/// How many recent searches are kept.
const int maxRecentSearches = 6;

/// [text] goes to the top of [current]: trimmed, without a copy of itself (any letter case),
/// keeping at most [maxRecentSearches]. An empty text changes nothing.
List<String> addRecentSearch(List<String> current, String text) {
  final value = text.trim();
  if (value.isEmpty) return List<String>.of(current);
  final lower = value.toLowerCase();
  final next = <String>[
    value,
    ...current.where((entry) => entry.trim().toLowerCase() != lower),
  ];
  return next.take(maxRecentSearches).toList();
}

/// True when [item] answers [query] (its name or category contains it, any letter case).
bool itemMatchesQuery(StoreItem item, String query) {
  final needle = query.trim().toLowerCase();
  if (needle.isEmpty) return false;
  return item.regularFitSlogan.toLowerCase().contains(needle) ||
      item.category.toLowerCase().contains(needle);
}

/// The Search screen. Its look comes from Figma (SearchView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
///
/// An empty field shows the recent searches of this phone (never the Figma examples). Typing
/// shows the real products that match, and "No Results Found!" when nothing does.
class SearchScreen extends StatefulWidget {
  const SearchScreen({
    super.key,
    this.apiClient,
    this.debounce = const Duration(milliseconds: 300),
  });

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  /// How long typing pauses before the products are asked for.
  final Duration debounce;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();
  final TextEditingController _field = TextEditingController();

  List<String> _recents = <String>[];

  /// The text being searched (trimmed); empty = show the recent searches.
  String _query = '';

  /// The products found for [_query]; null until the first answer arrives.
  List<StoreItem>? _results;
  int _requestId = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _loadRecents();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _field.dispose();
    super.dispose();
  }

  Future<void> _loadRecents() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getStringList(recentSearchesKey) ?? const <String>[];
      if (!mounted) return;
      setState(() => _recents = saved.take(maxRecentSearches).toList());
    } catch (_) {
      // no storage (e.g. a widget test): the list simply starts empty
    }
  }

  Future<void> _saveRecents(List<String> list) async {
    setState(() => _recents = list);
    try {
      final prefs = await SharedPreferences.getInstance();
      if (list.isEmpty) {
        await prefs.remove(recentSearchesKey);
      } else {
        await prefs.setStringList(recentSearchesKey, list);
      }
    } catch (_) {
      // the list still works for this visit
    }
  }

  void _remember(String text) {
    if (text.trim().isEmpty) return;
    _saveRecents(addRecentSearch(_recents, text));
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

  void _onChanged(String text) {
    _timer?.cancel();
    final query = text.trim();
    if (query.isEmpty) {
      _requestId++;
      setState(() {
        _query = '';
        _results = null;
      });
      return;
    }
    setState(() => _query = query);
    _timer = Timer(widget.debounce, () => _search(query));
  }

  Future<void> _search(String query) async {
    final id = ++_requestId;
    try {
      final items = await _api.listStoreItems(q: query);
      if (!mounted || id != _requestId) return;
      setState(() {
        _results = items.where((item) => itemMatchesQuery(item, query)).toList();
      });
    } catch (error) {
      if (!mounted || id != _requestId) return;
      setState(() => _results = const <StoreItem>[]);
      AppFeedback.error(context, _messageOf(error));
    }
  }

  void _submit(String text) {
    _timer?.cancel();
    final query = text.trim();
    if (query.isEmpty) return;
    _remember(query);
    setState(() => _query = query);
    _search(query);
  }

  void _useRecent(int index) {
    if (index < 0 || index >= _recents.length) return;
    final text = _recents[index];
    _field.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
    _submit(text);
  }

  void _removeRecent(int index) {
    if (index < 0 || index >= _recents.length) return;
    _saveRecents(List<String>.of(_recents)..removeAt(index));
  }

  void _openResult(int index) {
    final items = _results;
    if (items == null || index < 0 || index >= items.length) return;
    _remember(_query);
    Navigator.of(context).pushNamed(
      DesignRoutes.productDetails,
      arguments: items[index].id,
    );
  }

  @override
  Widget build(BuildContext context) {
    final searching = _query.isNotEmpty;
    final found = _results;
    return SearchView(
      fieldController: _field,
      onFieldChange: _onChanged,
      onFieldSubmit: _submit,
      autofocus: true,
      searchText: say(context, en: 'Search', ar: 'البحث'),
      recentSearchesText: say(
        context,
        en: 'Recent Searches',
        ar: 'عمليات البحث الأخيرة',
      ),
      clearAllText: say(context, en: 'Clear all', ar: 'مسح الكل'),
      emptyMessage: say(context, en: 'No Results Found!', ar: 'لا توجد نتائج!'),
      emptyMessage2: say(
        context,
        en: 'Try a similar word or something more general.',
        ar: 'جرّب كلمة مشابهة أو أكثر عمومية.',
      ),
      recents: _recents,
      onRecentTap: _useRecent,
      onRecentRemove: _removeRecent,
      onClearAll: () => _saveRecents(<String>[]),
      results: searching
          ? [
              for (final item in found ?? const <StoreItem>[])
                SearchResultItem(
                  image: _api.resolveImageUrl(item.image),
                  title: item.regularFitSlogan,
                  price: item.price,
                ),
            ]
          : null,
      resultsLoading: searching && found == null,
      onResultTap: _openResult,
      onBack: () => goBack(context, fallback: DesignRoutes.homepage),
      onBell: () => openNotifications(context),
      onMic: () => comingSoon(context),
    );
  }
}
