import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/design/screens/reviews_view.dart';
import 'package:mobile/screens/reviews_screen.dart';
import 'package:mobile/services/api_client.dart';

class _FakeApi extends ApiClient {
  _FakeApi(this.initial, this.afterAdd) : super(deviceIdProvider: () async => 'test-device');

  final ReviewSummary initial;
  final ReviewSummary afterAdd;
  final List<String> added = [];

  @override
  Future<ReviewSummary> getStoreReviews(String itemId) async => initial;

  @override
  Future<ReviewSummary> addStoreReview(
    String itemId, {
    required int rating,
    required String comment,
  }) async {
    added.add('$rating:$comment');
    return afterAdd;
  }
}

StoreReview _review(String comment) {
  return StoreReview(
    id: comment,
    itemId: 'item-1',
    authorName: 'Ann',
    rating: 4,
    comment: comment,
    createdAt: '2026-01-01T00:00:00.000Z',
  );
}

ReviewSummary _summary({
  required int count,
  required double average,
  List<StoreReview> reviews = const <StoreReview>[],
}) {
  return ReviewSummary(
    reviews: reviews,
    count: count,
    average: average,
    breakdown: <int, int>{1: 0, 2: 0, 3: 0, 4: count, 5: 0},
  );
}

Future<void> _pump(WidgetTester tester, _FakeApi api) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(MaterialApp(home: ReviewsScreen(itemId: 'item-1', apiClient: api)));
  await tester.pumpAndSettle();
}

ReviewsView _view(WidgetTester tester) => tester.widget<ReviewsView>(find.byType(ReviewsView));

Future<void> _openForm(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('writeReview')));
  await tester.pumpAndSettle();
}

Future<void> _rate(WidgetTester tester, int index) async {
  final stars = find.descendant(
    of: find.byKey(const ValueKey('ratingBar')),
    matching: find.byIcon(Icons.star_rounded),
  );
  await tester.tap(stars.at(index));
  await tester.pump();
}

Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  final empty = _summary(count: 0, average: 0);
  final filled = _summary(
    count: 4,
    average: 4.0,
    reviews: [_review('Great fit'), _review('Nice cloth')],
  );

  testWidgets('returns ReviewsView filled from the API', (tester) async {
    await _pump(tester, _FakeApi(filled, filled));
    final view = _view(tester);
    expect(view.ratingText, '4.0');
    expect(view.countText, '4 Ratings');
    expect(view.countText2, '4 Reviews');
    expect(view.descriptionText, 'Great fit');
    expect(view.descriptionText2, 'Nice cloth');
    expect(view.descriptionText3, '');
  });

  testWidgets('shows a retry button when loading fails', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: ReviewsScreen(itemId: '')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('retry')), findsOneWidget);
    expect(find.byType(ReviewsView), findsNothing);
    await _drain(tester);
  });

  testWidgets('rejects an empty rating and an empty comment before sending', (tester) async {
    final api = _FakeApi(empty, filled);
    await _pump(tester, api);
    await _openForm(tester);

    await tester.tap(find.byKey(const ValueKey('submitReview')));
    await tester.pump();
    expect(api.added, isEmpty);
    expect(find.text('Please choose a star rating.'), findsOneWidget);

    await _drain(tester);
    await _rate(tester, 3);
    await tester.tap(find.byKey(const ValueKey('submitReview')));
    await tester.pump();
    expect(api.added, isEmpty);
    expect(find.text('Please write a comment.'), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('submitting posts the review and refreshes the view', (tester) async {
    final api = _FakeApi(empty, filled);
    await _pump(tester, api);
    expect(_view(tester).ratingText, '0.0');

    await _openForm(tester);
    await _rate(tester, 3);
    await tester.enterText(find.byKey(const ValueKey('commentField')), 'Great fit');
    await tester.tap(find.byKey(const ValueKey('submitReview')));
    await tester.pumpAndSettle();

    expect(api.added, ['4:Great fit']);
    expect(_view(tester).ratingText, '4.0');
    expect(_view(tester).countText2, '4 Reviews');
    expect(_view(tester).descriptionText, 'Great fit');
    await _drain(tester);
  });

  testWidgets('the bell opens the Notifications screen', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    RouteSettings? opened;
    await tester.pumpWidget(
      MaterialApp(
        home: ReviewsScreen(itemId: 'item-1', apiClient: _FakeApi(filled, filled)),
        onGenerateRoute: (settings) {
          opened = settings;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => const Scaffold(body: Text('notifications-screen')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();
    expect(_view(tester).onBell, isNotNull);
    await tester.tap(find.byKey(const ValueKey('onBell')));
    await tester.pumpAndSettle();
    expect(opened?.name, '/notifications');
    expect(find.text('notifications-screen'), findsOneWidget);
  });

  testWidgets('lists every review with its stars, author and time', (tester) async {
    final now = DateTime.now().toUtc();
    final many = ReviewSummary(
      reviews: [
        StoreReview(
          id: 'r1',
          itemId: 'item-1',
          authorName: 'Sara',
          rating: 5,
          comment: 'Lovely shirt',
          createdAt: now.subtract(const Duration(days: 6)).toIso8601String(),
        ),
        StoreReview(
          id: 'r2',
          itemId: 'item-1',
          authorName: '3f2a9c1e-7b5d-4e2a-9c1e-7b5d4e2a9c1e',
          rating: 2,
          comment: 'Too small',
          createdAt: now.subtract(const Duration(days: 14)).toIso8601String(),
        ),
      ],
      count: 2,
      average: 3.5,
      breakdown: const <int, int>{1: 0, 2: 1, 3: 0, 4: 0, 5: 1},
    );
    await _pump(tester, _FakeApi(many, many));
    final view = _view(tester);
    expect(view.ratingValue, 3.5);
    expect(view.ratingFractions, [0.5, 0.0, 0.0, 0.5, 0.0]);
    expect(view.reviewItems!.map((r) => r.author), ['Sara', 'Customer']);
    expect(view.reviewItems!.map((r) => r.time), ['6 days ago', '2 weeks ago']);
    expect(view.reviewItems!.map((r) => r.rating), [5, 2]);
    expect(find.text('Lovely shirt'), findsOneWidget);
    expect(find.text('Too small'), findsOneWidget);
    expect(find.byKey(const ValueKey('reviews-list')), findsOneWidget);
  });

  testWidgets('the back arrow opens the item when there is nothing to go back to', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Object? opened;
    await tester.pumpWidget(
      MaterialApp(
        home: ReviewsScreen(itemId: 'item-1', apiClient: _FakeApi(filled, filled)),
        onGenerateRoute: (settings) {
          opened = settings.arguments;
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => Scaffold(body: Text('route ${settings.name}')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('onBack')));
    await tester.pumpAndSettle();
    expect(find.text('route /product-details'), findsOneWidget);
    expect(opened, 'item-1');
  });

  test('timeAgo and reviewAuthor read like the design', () {
    final now = DateTime.utc(2026, 11, 2, 12);
    String ago(Duration d) => timeAgo(now.subtract(d).toIso8601String(), now: now);
    expect(ago(const Duration(seconds: 10)), 'Just now');
    expect(ago(const Duration(minutes: 1)), '1 minute ago');
    expect(ago(const Duration(hours: 3)), '3 hours ago');
    expect(ago(const Duration(days: 6)), '6 days ago');
    expect(ago(const Duration(days: 7)), '1 week ago');
    expect(ago(const Duration(days: 60)), '2 months ago');
    expect(timeAgo('not a date'), '');
    expect(reviewAuthor('Wade Warren'), 'Wade Warren');
    expect(reviewAuthor(''), 'Customer');
    expect(reviewAuthor('device-1'), 'Customer');
  });
}
