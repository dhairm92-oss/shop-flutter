import 'package:flutter/material.dart';
import 'package:flutter_rating_bar/flutter_rating_bar.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/screens/reviews_view.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The yellow of the Figma stars.
const Color _starYellow = Color(0xFFFFA928);
const double _formStarSize = 28.0;

/// The Reviews screen. It loads the reviews of one store item through [ApiClient] and hands
/// [ReviewsView] the average (big stars), the share of each star value (bars) and every review
/// (a scrolling list in the Figma style). The black "Write a review" button opens the review
/// form with the [RatingBar]. The item id comes from [itemId] or from the route argument
/// (a String, a StoreItem or a Map holding `id`).
class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({super.key, this.itemId = '', this.apiClient});

  final String itemId;

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  late final ApiClient _api = widget.apiClient ?? createDefaultApiClient();

  ReviewSummary? _summary;
  bool _loading = true;
  bool _failed = false;
  bool _sending = false;
  bool _started = false;
  String _id = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _id = _resolveId();
    _load();
  }

  String _resolveId() {
    final given = widget.itemId.trim();
    if (given.isNotEmpty) return given;
    final args = ModalRoute.of(context)?.settings.arguments;
    if (args is String) return args.trim();
    if (args is StoreItem) return args.id;
    if (args is Map) {
      final value = args['id'] ?? args['itemId'];
      if (value is String) return value.trim();
    }
    return '';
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

  Future<void> _load() async {
    if (_id.isEmpty) {
      setState(() {
        _loading = false;
        _failed = true;
      });
      return;
    }
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final summary = await _api.getStoreReviews(_id);
      if (!mounted) return;
      setState(() {
        _summary = summary;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failed = true;
      });
      AppFeedback.error(context, _messageOf(error));
    }
  }

  /// Sends the review; true when it was saved and the summary was refreshed.
  Future<bool> _submit(int rating, String comment) async {
    if (_sending) return false;
    final text = comment.trim();
    if (rating < 1) {
      AppFeedback.error(
        context,
        say(context, en: 'Please choose a star rating.', ar: 'اختر تقييماً بالنجوم.'),
      );
      return false;
    }
    if (text.isEmpty) {
      AppFeedback.error(
        context,
        say(context, en: 'Please write a comment.', ar: 'اكتب تعليقاً.'),
      );
      return false;
    }
    _sending = true;
    try {
      final summary = await _api.addStoreReview(_id, rating: rating, comment: text);
      if (!mounted) return false;
      setState(() => _summary = summary);
      AppFeedback.success(
        context,
        say(context, en: 'Thank you for your review!', ar: 'شكراً على تقييمك!'),
      );
      return true;
    } catch (error) {
      if (!mounted) return false;
      AppFeedback.error(context, _messageOf(error));
      return false;
    } finally {
      _sending = false;
    }
  }

  void _openForm() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: themed(AppColors.primary0),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _ReviewForm(onSubmit: _submit),
    );
  }

  /// The bell opens the Notifications screen on top of this one.
  void _openBell() {
    Navigator.of(context).pushNamed(DesignRoutes.notifications);
  }

  String _commentAt(ReviewSummary summary, int index) {
    return index < summary.reviews.length ? summary.reviews[index].comment : '';
  }

  void _back() {
    if (_id.isEmpty) {
      goBack(context, fallback: DesignRoutes.homepage);
    } else {
      goBack(context, fallback: DesignRoutes.productDetails, arguments: _id);
    }
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final summary = _summary;
    if (_loading) {
      return Scaffold(
        backgroundColor: themed(AppColors.primary0),
        body: Center(
          child: CircularProgressIndicator(
            key: const ValueKey('loading'),
            color: themed(AppColors.primary900),
          ),
        ),
      );
    }
    if (_failed || summary == null) {
      return Scaffold(
        backgroundColor: themed(AppColors.primary0),
        body: SafeArea(
          child: Stack(
            children: [
              Positioned(
                left: 24,
                top: 16,
                child: IconButton(
                  key: const ValueKey('failedBack'),
                  icon: Icon(Icons.arrow_back, color: themed(AppColors.primary900)),
                  onPressed: _back,
                ),
              ),
              Center(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        say(context, en: 'Could not load the reviews', ar: 'تعذر تحميل التقييمات'),
                        style: AppText.b1Medium.copyWith(color: themed(AppColors.primary900)),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 16),
                      _BlackButton(
                        key: const ValueKey('retry'),
                        label: say(context, en: 'Try again', ar: 'حاول مرة أخرى'),
                        onPressed: _load,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }
    return Stack(
      children: [
        ReviewsView(
          reviewsText: say(context, en: 'Reviews', ar: 'التقييمات'),
          ratingText: summary.average.toStringAsFixed(1),
          countText: say(context, en: '${summary.count} Ratings', ar: '${summary.count} تقييم'),
          countText2: say(context, en: '${summary.count} Reviews', ar: '${summary.count} تقييم'),
          mostRelevantText: say(context, en: 'Most Relevant', ar: 'الأكثر صلة'),
          descriptionText: _commentAt(summary, 0),
          descriptionText2: _commentAt(summary, 1),
          descriptionText3: _commentAt(summary, 2),
          ratingValue: summary.average,
          ratingFractions: [for (var star = 5; star >= 1; star--) summary.fractionFor(star)],
          reviewItems: [
            for (final review in summary.reviews)
              ReviewsReviewItem(
                rating: review.rating.clamp(0, 5).toInt(),
                comment: review.comment,
                author: reviewAuthor(review.authorName),
                time: timeAgo(review.createdAt),
              ),
          ],
          onBack: _back,
          onBell: _openBell,
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 24,
          child: SafeArea(
            top: false,
            child: _BlackButton(
              key: const ValueKey('writeReview'),
              label: say(context, en: 'Write a review', ar: 'اكتب تقييماً'),
              icon: Icons.rate_review_outlined,
              onPressed: _openForm,
            ),
          ),
        ),
      ],
    );
  }
}

/// The name under a review. Reviews left from the app carry the phone's id, which is
/// not a name, so those read "Customer".
String reviewAuthor(String authorName) {
  final name = authorName.trim();
  final looksLikeId = RegExp(r'^[0-9a-fA-F-]{16,}$').hasMatch(name) || name.startsWith('device-');
  if (name.isEmpty || looksLikeId) return 'Customer';
  return name;
}

/// "Just now", "5 minutes ago", "6 days ago", "1 week ago", "2 months ago"... from an ISO date.
String timeAgo(String isoDate, {DateTime? now}) {
  final when = DateTime.tryParse(isoDate);
  if (when == null) return '';
  final diff = (now ?? DateTime.now()).toUtc().difference(when.toUtc());
  String unit(int n, String word) => '$n $word${n == 1 ? '' : 's'} ago';
  if (diff.inMinutes < 1) return 'Just now';
  if (diff.inHours < 1) return unit(diff.inMinutes, 'minute');
  if (diff.inDays < 1) return unit(diff.inHours, 'hour');
  if (diff.inDays < 7) return unit(diff.inDays, 'day');
  if (diff.inDays < 30) return unit(diff.inDays ~/ 7, 'week');
  if (diff.inDays < 365) return unit(diff.inDays ~/ 30, 'month');
  return unit(diff.inDays ~/ 365, 'year');
}

/// The black, rounded button of the design (like "Add to Cart").
class _BlackButton extends StatelessWidget {
  const _BlackButton({super.key, required this.label, required this.onPressed, this.icon});

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 54,
      width: double.infinity,
      child: FilledButton(
        onPressed: onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: themed(AppColors.primary900),
          foregroundColor: themed(AppColors.primary0),
          disabledBackgroundColor: themed(AppColors.primary200),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadii.lg)),
          textStyle: AppText.b1Medium,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[Icon(icon, size: 20), const SizedBox(width: 10)],
            Text(label),
          ],
        ),
      ),
    );
  }
}

/// The review form: the star [RatingBar], a comment field and the submit button.
class _ReviewForm extends StatefulWidget {
  const _ReviewForm({required this.onSubmit});

  final Future<bool> Function(int rating, String comment) onSubmit;

  @override
  State<_ReviewForm> createState() => _ReviewFormState();
}

class _ReviewFormState extends State<_ReviewForm> {
  final TextEditingController _comment = TextEditingController();
  double _rating = 0;
  bool _sending = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_sending) return;
    setState(() => _sending = true);
    final saved = await widget.onSubmit(_rating.round(), _comment.text);
    if (!mounted) return;
    if (saved) {
      Navigator.of(context).pop();
    } else {
      setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(24, 24, 24, 24 + MediaQuery.of(context).viewInsets.bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            say(context, en: 'Write a review', ar: 'اكتب تقييماً'),
            style: AppText.h4Semibold.copyWith(color: themed(AppColors.primary900)),
          ),
          const SizedBox(height: 12),
          KeyedSubtree(
            key: const ValueKey('ratingBar'),
            child: RatingBar.builder(
              initialRating: _rating,
              minRating: 1,
              itemCount: 5,
              itemSize: _formStarSize,
              allowHalfRating: false,
              glow: false,
              itemBuilder: (context, index) => const Icon(Icons.star_rounded, color: _starYellow),
              onRatingUpdate: (value) => setState(() => _rating = value),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('commentField'),
            controller: _comment,
            minLines: 2,
            maxLines: 4,
            style: AppText.b1Regular.copyWith(color: themed(AppColors.primary900)),
            decoration: InputDecoration(
              hintText: say(context, en: 'Your comment', ar: 'تعليقك'),
              hintStyle: AppText.b1Regular.copyWith(color: themed(AppColors.primary400)),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadii.lg),
                borderSide: BorderSide(color: themed(AppColors.primary100)),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadii.lg),
                borderSide: BorderSide(color: themed(AppColors.primary900)),
              ),
            ),
          ),
          const SizedBox(height: 12),
          _BlackButton(
            key: const ValueKey('submitReview'),
            label: say(context, en: 'Submit', ar: 'إرسال'),
            onPressed: _sending ? null : _send,
          ),
        ],
      ),
    );
  }
}
