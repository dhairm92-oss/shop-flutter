import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Star, Trash2 } from 'lucide-react';
import { describeError } from '../core/validation';
import { Button, ErrorText, FIELD_CLASS, GlassCard, PageHeader, cx } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';

const LOAD_ERROR = 'تعذر تحميل البيانات، حاول مرة أخرى';
const PARTIAL_LOAD_ERROR = 'تعذر تحميل مراجعات بعض المنتجات، قد تكون القائمة ناقصة';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const EMPTY_TEXT = 'لا توجد تقييمات مطابقة';
const STAR_VALUES = [5, 4, 3, 2, 1];

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

async function loadProductReviews(api, product) {
  const reviews = asArray(await api.list(`/api/reviews/product/${product.id}`));
  return reviews.map((review) => ({ ...review, productTitle: product.titleAr }));
}

async function loadAllReviews(api) {
  const products = asArray(await api.list('/api/products'));
  const results = await Promise.allSettled(
    products.map((product) => loadProductReviews(api, product))
  );
  const reviews = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  const failed = results.some((result) => result.status === 'rejected');
  return { reviews, failed };
}

function matchesFilters(review, stars, productQuery) {
  if (stars !== 'ALL' && Number(review.rating) !== Number(stars)) return false;
  if (productQuery === '') return true;
  return String(review.productTitle ?? '').toLowerCase().includes(productQuery);
}

function StarRating({ rating }) {
  const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return (
    <span className="inline-flex items-center gap-2" aria-label={`${value} من 5 نجوم`} role="img">
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((index) => (
          <Star key={index} className={cx('w-4 h-4', index <= value ? 'fill-warning text-warning' : 'text-border')} />
        ))}
      </span>
      <span aria-hidden="true" className="text-xs font-semibold text-content-muted">
        {rating} / 5
      </span>
    </span>
  );
}

export default function ReviewsPage({ api }) {
  const toast = useToast();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [stars, setStars] = useState('ALL');
  const [product, setProduct] = useState('');
  const [deletingIds, setDeletingIds] = useState([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const result = await loadAllReviews(api);
        if (!active) return;
        setReviews(result.reviews);
        if (result.failed) setLoadError(PARTIAL_LOAD_ERROR);
      } catch (err) {
        if (active) setLoadError(describeError(err, LOAD_ERROR));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [api]);

  const visibleReviews = useMemo(() => {
    const query = product.trim().toLowerCase();
    return reviews.filter((review) => matchesFilters(review, stars, query));
  }, [reviews, stars, product]);
  const paging = usePagination(visibleReviews, { resetKey: `${stars}|${product}` });

  const handleDelete = async (reviewId) => {
    if (deletingIds.includes(reviewId)) return;
    setDeletingIds((prev) => [...prev, reviewId]);
    setActionError('');
    try {
      await api.call(`/api/admin/reviews/${reviewId}`, { method: 'DELETE' });
      setReviews((prev) => prev.filter((review) => review.id !== reviewId));
      toast.success('تم حذف التقييم');
    } catch (err) {
      setActionError(describeError(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setDeletingIds((prev) => prev.filter((id) => id !== reviewId));
    }
  };

  const columns = [
    { key: 'product', header: 'المنتج', className: 'font-semibold text-content', render: (review) => review.productTitle },
    { key: 'customer', header: 'العميل', render: (review) => review.user?.name ?? review.userId },
    { key: 'rating', header: 'التقييم', render: (review) => <StarRating rating={review.rating} /> },
    { key: 'comment', header: 'التعليق', className: 'text-content-muted max-w-xs', render: (review) => review.comment },
    {
      key: 'actions',
      header: 'إجراءات',
      render: (review) => (
        <Button
          variant="ghost"
          size="sm"
          icon={Trash2}
          onClick={() => handleDelete(review.id)}
          disabled={deletingIds.includes(review.id)}
          aria-label={`حذف تقييم ${review.productTitle}`}
          className="text-danger hover:text-danger"
        >
          حذف التقييم
        </Button>
      )
    }
  ];

  return (
    <section aria-label="قسم التقييمات" className="space-y-6">
      <PageHeader title="التقييمات" description="مراجعات العملاء على منتجات المتجر." />
      <ErrorText>{loadError}</ErrorText>
      <ErrorText>{actionError}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">مراجعات وتقييمات المنتجات</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="فلتر النجوم"
              value={stars}
              onChange={(event) => setStars(event.target.value)}
              className={cx(FIELD_CLASS, 'sm:w-40')}
            >
              <option value="ALL">كل التقييمات</option>
              {STAR_VALUES.map((value) => (
                <option key={value} value={String(value)}>
                  {value} نجوم
                </option>
              ))}
            </select>
            <SearchInput label="فلتر المنتج" placeholder="ابحث باسم المنتج" value={product} onChange={setProduct} />
          </div>
        </div>
        <DataTable
          caption="قائمة التقييمات"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={MessageSquare}
          emptyTitle={EMPTY_TEXT}
          emptyHint={reviews.length > 0 ? 'جرّب تغيير فلتر النجوم أو اسم المنتج.' : 'ستظهر هنا تقييمات العملاء.'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>
    </section>
  );
}
