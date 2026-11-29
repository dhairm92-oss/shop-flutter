import React, { useEffect, useMemo, useState } from 'react';
import { Heart, Smartphone, Trophy } from 'lucide-react';
import { Badge, ErrorText, GlassCard, PageHeader, Skeleton } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { CountUp } from '../design/motion';
import { AdminTokenCard } from './StoreCategoriesPage';
import { useAdminToken } from '../core/adminToken';

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000';

const LOAD_ERROR = 'تعذر تحميل المفضلات، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';

async function fetchFavorites(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-admin-token'] = token;
  const response = await fetch(`${API_BASE_URL}/api/admin/store/favorites`, { method: 'GET', headers });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(data?.message ?? LOAD_ERROR);
    error.status = response.status;
    throw error;
  }
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.favorites)) return data.favorites;
  return Array.isArray(data?.data) ? data.data : [];
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

export function sloganOf(favorite) {
  return favorite.item?.regularFitSlogan ?? favorite.regularFitSlogan ?? favorite.itemId ?? '-';
}

function messageFor(error) {
  return error?.status === 401 || error?.status === 403 ? TOKEN_ERROR : LOAD_ERROR;
}

/** Totals for the summary cards: favourites, distinct devices and the most-loved item. */
export function summarizeFavorites(favorites) {
  const list = Array.isArray(favorites) ? favorites : [];
  const devices = new Set(list.map((favorite) => favorite.deviceId).filter(Boolean));
  const perItem = new Map();
  list.forEach((favorite) => {
    const key = favorite.itemId ?? sloganOf(favorite);
    const entry = perItem.get(key) ?? { name: sloganOf(favorite), count: 0 };
    entry.count += 1;
    perItem.set(key, entry);
  });
  let top = null;
  perItem.forEach((entry) => {
    if (!top || entry.count > top.count) top = entry;
  });
  return { total: list.length, devices: devices.size, top };
}

function SummaryCard({ label, icon: Icon, loading, children }) {
  return (
    <GlassCard tilt className="p-5 h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-content-muted">{label}</p>
          <div className="mt-2 text-2xl font-bold text-content truncate">{loading ? <Skeleton className="h-7 w-16" /> : children}</div>
        </div>
        <span className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-2xl bg-accent-gradient text-white shadow-glow">
          <Icon aria-hidden="true" className="w-5 h-5" />
        </span>
      </div>
    </GlassCard>
  );
}

export default function StoreFavoritesPage() {
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchFavorites(sentToken)
      .then((items) => {
        if (!active) return;
        setFavorites(items);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setFavorites([]);
        setError(messageFor(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sentToken]);

  // setToken saves the shared token, so every other page sees it too.
  const handleToken = (next) => setToken(next);

  const summary = useMemo(() => summarizeFavorites(favorites), [favorites]);
  const visibleFavorites = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return favorites;
    return favorites.filter((favorite) =>
      [favorite.deviceId, sloganOf(favorite)].some((value) => String(value ?? '').toLowerCase().includes(needle))
    );
  }, [favorites, query]);
  const paging = usePagination(visibleFavorites, { resetKey: query });

  const columns = [
    {
      key: 'device',
      header: 'معرف الجهاز',
      render: (favorite) => (
        <span className="inline-flex items-center gap-2">
          <Smartphone aria-hidden="true" className="w-4 h-4 text-content-muted" />
          <span className="font-mono text-xs" dir="ltr">
            {favorite.deviceId}
          </span>
        </span>
      )
    },
    {
      key: 'item',
      header: 'شعار العنصر',
      render: (favorite) => (
        <span className="inline-flex items-center gap-2 font-semibold text-content">
          <Heart aria-hidden="true" className="w-4 h-4 fill-danger text-danger" />
          {sloganOf(favorite)}
        </span>
      )
    },
    { key: 'date', header: 'التاريخ', className: 'whitespace-nowrap', render: (favorite) => formatDate(favorite.createdAt) }
  ];

  return (
    <section aria-label="مفضلات المتجر" className="space-y-6">
      <PageHeader title="مفضلات المتجر" description="العناصر التي أضافها زوار التطبيق إلى المفضلة من أجهزتهم." />

      <AdminTokenCard id="store-favorites-token" value={token} onChange={handleToken} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="إجمالي المفضلات" icon={Heart} loading={loading}>
          <CountUp value={summary.total} label={`إجمالي المفضلات: ${summary.total}`} />
        </SummaryCard>
        <SummaryCard label="الأجهزة" icon={Smartphone} loading={loading}>
          <CountUp value={summary.devices} label={`الأجهزة: ${summary.devices}`} />
        </SummaryCard>
        <SummaryCard label="الأكثر تفضيلاً" icon={Trophy} loading={loading}>
          {summary.top ? (
            <span className="flex items-center gap-2 text-base">
              <span className="truncate">{summary.top.name}</span>
              <Badge tone="accent">{summary.top.count}</Badge>
            </span>
          ) : (
            <span className="text-base text-content-muted">-</span>
          )}
        </SummaryCard>
      </div>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">سجل المفضلات</h3>
          <SearchInput label="بحث في المفضلات" placeholder="ابحث بمعرف الجهاز أو العنصر" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="مفضلات المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={Heart}
          emptyTitle={error ? 'تعذر عرض المفضلات' : 'لا توجد مفضلات بعد'}
          emptyHint={
            error
              ? 'تحقق من رمز الأدمن ثم حاول مرة أخرى.'
              : favorites.length > 0
                ? 'لا توجد مفضلة تطابق البحث.'
                : 'ستظهر هنا العناصر التي يضيفها الزوار إلى المفضلة.'
          }
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>
    </section>
  );
}
