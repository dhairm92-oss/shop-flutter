// Hand-written from the Figma frames "My Orders - Ongoing", "- Ongoing - Empty", "- Completed" and
// "- Completed - Review" (measured on the 390 x 844 frames). One view draws all four: the tab, the
// cards (or the empty message) and the Leave a Review sheet are told what to show by its parameters;
// behaviour lives in MyOrdersScreen.
// ignore_for_file: type=lint
import 'package:flutter/material.dart';
import '../../screens/account_backdrop.dart';

import 'package:flutter_svg/flutter_svg.dart';

import '../theme.dart';
import '../bell_badge.dart';
import 'orders_canvas.dart';
import '../../core/localization/tr_text.dart';

/// The two tabs under the title.
enum MyOrdersTab { ongoing, completed }

/// The button at the bottom right of a card.
enum MyOrderAction { track, leaveReview, rated }

/// One card: one product of one order.
class MyOrdersCard {
  const MyOrdersCard({
    required this.title,
    required this.size,
    required this.price,
    required this.status,
    required this.action,
    this.image = '',
    this.done = false,
    this.rating = '',
  });

  final String title;

  /// "Size M" (empty when the product has no size).
  final String size;
  final String price;

  /// The chip at the top right: In Transit, Picked, Packing or Completed.
  final String status;

  /// A delivered order's chip is green.
  final bool done;
  final MyOrderAction action;

  /// The rating shown on the button when [action] is [MyOrderAction.rated], e.g. "4/5".
  final String rating;

  /// A full picture address ('' draws the plain placeholder).
  final String image;
}

class MyOrdersView extends StatelessWidget {
  const MyOrdersView({
    super.key,
    this.title = 'My Orders',
    this.ongoingText = 'Ongoing',
    this.completedText = 'Completed',
    this.tab = MyOrdersTab.ongoing,
    this.cards = const <MyOrdersCard>[],
    this.emptyTitle = 'No Ongoing Orders!',
    this.emptyBody = 'You don’t have any ongoing orders at this time.',
    this.trackText = 'Track Order',
    this.leaveReviewText = 'Leave Review',
    this.loading = false,
    this.onBack,
    this.onBell,
    this.onTab,
    this.onTrack,
    this.onLeaveReview,
    this.bottomBar,
    this.overlay,
  });

  final String title;
  final String ongoingText;
  final String completedText;
  final MyOrdersTab tab;
  final List<MyOrdersCard> cards;

  /// Shown instead of the cards when there are none (and the orders have loaded).
  final String emptyTitle;
  final String emptyBody;
  final String trackText;
  final String leaveReviewText;

  /// While the orders load nothing is drawn under the tabs (never sample cards).
  final bool loading;
  final VoidCallback? onBack;
  final VoidCallback? onBell;
  final ValueChanged<MyOrdersTab>? onTab;
  final ValueChanged<int>? onTrack;
  final ValueChanged<int>? onLeaveReview;

  /// Replaces the bottom bar (the animated one).
  final Widget? bottomBar;

  /// Drawn over everything, in canvas coordinates (the Leave a Review sheet).
  final Widget? overlay;

  static const String _box = '''
<svg width="52" height="56" viewBox="0 0 52 56" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M26 2.5L49.5 14.5V40.5L26 53.5L2.5 40.5V14.5L26 2.5Z" fill="#F0F0F0" stroke="#BDBDBD" stroke-width="3" stroke-linejoin="round"/>
<path d="M2.5 14.5L26 27L49.5 14.5M26 27V53.5" stroke="#BDBDBD" stroke-width="3" stroke-linejoin="round"/>
<path d="M38 8.5V22" stroke="#BDBDBD" stroke-width="3" stroke-linecap="round"/>
</svg>''';

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary400);
    final line = themed(AppColors.primary100);
    final white = themed(AppColors.primary0);
    final ongoing = tab == MyOrdersTab.ongoing;

    return OrdersCanvas(
      backdrop: const AccountBackdrop(),
      children: [
        // the cards (or the empty message) under the tabs
        if (cards.isNotEmpty)
          PositionedDirectional(
            start: 0,
            top: 186,
            width: 390,
            height: 572,
            child: ListView.separated(
              key: const ValueKey('orders-list'),
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
              itemCount: cards.length,
              separatorBuilder: (_, __) => const SizedBox(height: 14),
              itemBuilder: (context, i) => _card(i, cards[i], ink, grey, line, white),
            ),
          )
        else if (!loading) ...[
          PositionedDirectional(
            start: 169,
            top: 343,
            width: 52,
            height: 56,
            child: SvgPicture.string(_box, key: const ValueKey('orders-empty-icon')),
          ),
          PositionedDirectional(
            start: 0,
            top: 427,
            width: 390,
            child: TrText(
              emptyTitle,
              textAlign: TextAlign.center,
              style: AppText.h4Semibold.copyWith(color: ink),
            ),
          ),
          PositionedDirectional(
            start: 70,
            top: 462,
            width: 250,
            child: TrText(
              emptyBody,
              textAlign: TextAlign.center,
              style: AppText.b1Regular.copyWith(color: grey),
            ),
          ),
        ],

        // the header
        PositionedDirectional(
          start: 0,
          top: 61,
          width: 390,
          height: 28,
          child: IgnorePointer(
            child: Center(
              child: TrText(title, style: AppText.h4Semibold.copyWith(color: ink)),
            ),
          ),
        ),
        PositionedDirectional(
          start: 24,
          top: 61,
          width: 24,
          height: 24,
          child: GestureDetector(
            key: const ValueKey('my-orders-back'),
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
            key: const ValueKey('my-orders-bell'),
            behavior: HitTestBehavior.opaque,
            onTap: onBell,
            child: BellBadge(child: SvgPicture.asset('assets/figma/mycart-bell-02f9b1.svg', fit: BoxFit.contain)),
          ),
        ),

        // the two tabs
        PositionedDirectional(
          start: 24,
          top: 112,
          width: 342,
          height: 54,
          child: Container(
            decoration: BoxDecoration(
              color: line,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Stack(
              children: [
                AnimatedPositionedDirectional(
                  duration: const Duration(milliseconds: 200),
                  curve: Curves.easeOutCubic,
                  start: ongoing ? 8 : 171,
                  top: 8,
                  width: 163,
                  height: 38,
                  child: Container(
                    key: const ValueKey('orders-tab-pill'),
                    decoration: BoxDecoration(
                      color: white,
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ),
                _tab(MyOrdersTab.ongoing, ongoingText, 8, ongoing, ink, grey),
                _tab(MyOrdersTab.completed, completedText, 171, !ongoing, ink, grey),
              ],
            ),
          ),
        ),

        // the bottom bar
        if (bottomBar != null)
          PositionedDirectional(start: 0, top: 758, width: 390, height: 86, child: bottomBar!),
        if (overlay != null) Positioned.fill(child: overlay!),
      ],
    );
  }

  Widget _tab(MyOrdersTab value, String text, double left, bool active, Color ink, Color grey) {
    return PositionedDirectional(
      start: left,
      top: 8,
      width: 163,
      height: 38,
      child: GestureDetector(
        key: ValueKey(value == MyOrdersTab.ongoing ? 'tab-ongoing' : 'tab-completed'),
        behavior: HitTestBehavior.opaque,
        onTap: () => onTab?.call(value),
        child: Center(
          child: TrText(
            text,
            style: AppText.b2Medium.copyWith(color: active ? ink : grey),
          ),
        ),
      ),
    );
  }

  Widget _card(int i, MyOrdersCard card, Color ink, Color grey, Color line, Color white) {
    final chipBg = card.done ? themed(AppColors.primary) : line;
    final chipInk = card.done ? themed(AppColors.successGreen) : ink;
    return SizedBox(
      key: ValueKey('order-card-$i'),
      height: 107,
      child: Container(
        decoration: BoxDecoration(
          color: white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: line),
        ),
        child: Stack(
          children: [
            PositionedDirectional(
              start: 14,
              top: 13,
              width: 83,
              height: 79,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(AppRadii.md),
                child: Container(
                  color: themed(const Color(0xFFF3F3F3)),
                  child: card.image.isEmpty
                      ? null
                      : Image.network(
                          card.image,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                        ),
                ),
              ),
            ),
            // title and status chip share one row so they never touch
            PositionedDirectional(
              start: 113,
              end: 14,
              top: 13,
              height: 20,
              child: Row(
                children: [
                  Expanded(
                    child: TrText(
                      card.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.b1Semibold.copyWith(color: ink),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Container(
                    key: ValueKey('order-status-$i'),
                    height: 20,
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    decoration: BoxDecoration(
                      color: chipBg,
                      borderRadius: BorderRadius.circular(AppRadii.md),
                    ),
                    child: Center(
                      widthFactor: 1.0,
                      child: TrText(
                        card.status,
                        style: AppText.b3Medium.copyWith(color: chipInk, height: 1.2),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (card.size.isNotEmpty)
              PositionedDirectional(
                start: 113,
                top: 36,
                width: 150,
                child: TrText(
                  card.size,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.b2Regular.copyWith(color: grey),
                ),
              ),
            PositionedDirectional(
              start: 113,
              top: 72,
              width: 130,
              child: TrText(
                card.price,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppText.b1Semibold.copyWith(color: ink),
              ),
            ),
            PositionedDirectional(
              end: 14,
              top: 63,
              width: card.action == MyOrderAction.rated ? 66 : 90,
              height: card.action == MyOrderAction.rated ? 28 : 29,
              child: _action(i, card, ink, line, white),
            ),
          ],
        ),
      ),
    );
  }

  Widget _action(int i, MyOrdersCard card, Color ink, Color line, Color white) {
    switch (card.action) {
      case MyOrderAction.track:
      case MyOrderAction.leaveReview:
        final track = card.action == MyOrderAction.track;
        return GestureDetector(
          key: ValueKey(track ? 'track-$i' : 'review-$i'),
          behavior: HitTestBehavior.opaque,
          onTap: () => (track ? onTrack : onLeaveReview)?.call(i),
          child: Container(
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: ink,
              borderRadius: BorderRadius.circular(AppRadii.lg),
            ),
            child: TrText(
              track ? trackText : leaveReviewText,
              style: AppText.b3Medium.copyWith(color: white, height: 1.2),
            ),
          ),
        );
      case MyOrderAction.rated:
        return Container(
          key: ValueKey('rated-$i'),
          decoration: BoxDecoration(
            color: white,
            borderRadius: BorderRadius.circular(AppRadii.lg),
            border: Border.all(color: line),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.star_rounded, size: 16, color: Color(0xFFFFA928)),
              const SizedBox(width: 4),
              TrText(card.rating, style: AppText.b3Medium.copyWith(color: ink, height: 1.2)),
            ],
          ),
        );
    }
  }
}

/// The Leave a Review sheet of the frame "My Orders - Completed - Review": a dimmed screen with the
/// white sheet from y = 428 to the bottom.
class LeaveReviewSheet extends StatelessWidget {
  const LeaveReviewSheet({
    super.key,
    required this.rating,
    required this.controller,
    this.title = 'Leave a Review',
    this.question = 'How was your order?',
    this.hint = 'Please give your rating and also your review.',
    this.placeholder = 'Write your review...',
    this.submitText = 'Submit',
    this.submitting = false,
    this.onRating,
    this.onClose,
    this.onSubmit,
  });

  final int rating;
  final TextEditingController controller;
  final String title;
  final String question;
  final String hint;
  final String placeholder;
  final String submitText;
  final bool submitting;
  final ValueChanged<int>? onRating;
  final VoidCallback? onClose;
  final VoidCallback? onSubmit;

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary400);
    final line = themed(AppColors.primary100);
    final white = themed(AppColors.primary0);
    return Stack(
      children: [
        // the dim background: a tap closes the sheet
        Positioned.fill(
          child: GestureDetector(
            key: const ValueKey('review-dim'),
            behavior: HitTestBehavior.opaque,
            onTap: onClose,
            child: Container(color: AppColors.surface),
          ),
        ),
        PositionedDirectional(
          start: 0,
          top: 428,
          width: 390,
          height: 416,
          child: Container(
            key: const ValueKey('review-sheet'),
            decoration: BoxDecoration(
              color: white,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            ),
            child: Stack(
              children: [
                PositionedDirectional(
                  start: 163,
                  top: 10,
                  width: 64,
                  height: 6,
                  child: Container(
                    decoration: BoxDecoration(color: line, borderRadius: BorderRadius.circular(3)),
                  ),
                ),
                PositionedDirectional(
                  start: 24,
                  top: 31,
                  child: TrText(title, style: AppText.h4Semibold.copyWith(color: ink)),
                ),
                PositionedDirectional(
                  start: 341,
                  top: 31,
                  width: 24,
                  height: 24,
                  child: GestureDetector(
                    key: const ValueKey('review-close'),
                    behavior: HitTestBehavior.opaque,
                    onTap: onClose,
                    child: SvgPicture.asset('assets/figma/newaddress-cancel-0a7590.svg', fit: BoxFit.contain),
                  ),
                ),
                PositionedDirectional(start: 24, top: 69, width: 342, height: 1, child: Container(color: line)),
                PositionedDirectional(
                  start: 24,
                  top: 86,
                  child: TrText(question, style: AppText.b1Semibold.copyWith(color: ink)),
                ),
                PositionedDirectional(
                  start: 24,
                  top: 112,
                  child: TrText(hint, style: AppText.b2Regular.copyWith(color: grey)),
                ),
                PositionedDirectional(
                  start: 0,
                  top: 152,
                  width: 390,
                  height: 30,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (var n = 1; n <= 5; n++) ...[
                        if (n > 1) const SizedBox(width: 16),
                        GestureDetector(
                          key: ValueKey('review-star-$n'),
                          behavior: HitTestBehavior.opaque,
                          onTap: () => onRating?.call(n),
                          child: SvgPicture.asset(
                            'assets/figma/reviews-star-00481b.svg',
                            width: 30,
                            height: 28,
                            colorFilter: n <= rating
                                ? null
                                : ColorFilter.mode(themed(AppColors.primary200), BlendMode.srcIn),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                PositionedDirectional(
                  start: 24,
                  top: 202,
                  width: 342,
                  height: 112,
                  child: Container(
                    decoration: BoxDecoration(
                      color: white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: line),
                    ),
                    padding: const EdgeInsets.fromLTRB(20, 14, 20, 8),
                    child: TextField(
                      key: const ValueKey('review-text'),
                      controller: controller,
                      maxLines: null,
                      expands: true,
                      textAlignVertical: TextAlignVertical.top,
                      style: AppText.b1Regular.copyWith(color: ink),
                      cursorColor: ink,
                      decoration: InputDecoration(
                        isCollapsed: true,
                        border: InputBorder.none,
                        hintText: placeholder,
                        hintStyle: AppText.b1Regular.copyWith(color: grey),
                      ),
                    ),
                  ),
                ),
                PositionedDirectional(
                  start: 24,
                  top: 331,
                  width: 342,
                  height: 54,
                  child: GestureDetector(
                    key: const ValueKey('review-submit'),
                    behavior: HitTestBehavior.opaque,
                    onTap: submitting ? null : onSubmit,
                    child: Container(
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: submitting ? grey : ink,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: TrText(submitText, style: AppText.b1Medium.copyWith(color: white)),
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
}
