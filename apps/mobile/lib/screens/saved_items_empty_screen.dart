import 'package:flutter/material.dart';

import '../core/animated_tab_bar.dart';
import '../design/feedback.dart';
import '../design/screens/saved_items_empty_view.dart';
import 'saved_items_screen.dart'
    show
        openAccount,
        openCart,
        openHome,
        openNotifications,
        openSavedItemsBack,
        openSavedItemsTab,
        openSearch;

/// The SavedItemsEmpty screen. Its look comes from Figma (SavedItemsEmptyView, regenerated on every design
/// sync); its behaviour lives here and a design sync never changes this file.
class SavedItemsEmptyScreen extends StatelessWidget {
  const SavedItemsEmptyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return SavedItemsEmptyView(
      savedItemsText: say(context, en: 'Saved Items', ar: 'المحفوظات'),
      noSavedItemsText: say(
        context,
        en: 'No Saved Items!',
        ar: 'لا توجد محفوظات!',
      ),
      youDonTText: say(
        context,
        en: 'You don’t have any saved items. Go to home and add some.',
        ar: 'ليس لديك أي محفوظات. اذهب للرئيسية وأضف بعضها.',
      ),
      onBack: () => openSavedItemsBack(context),
      onHome: () => openHome(context),
      onSearch: () => openSearch(context),
      onCart: () => openCart(context),
      onAccount: () => openAccount(context),
      onBell: () => openNotifications(context),
      bottomBar: AnimatedTabBar(
        selected: AppTab.saved,
        onTap: (tab) => openSavedItemsTab(context, tab),
      ),
    );
  }
}
