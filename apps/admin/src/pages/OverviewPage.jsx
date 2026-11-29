import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, DollarSign, Package, PackageCheck, ShoppingCart, Users } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { describeError } from '../core/validation';
import { useTheme } from '../core/themeContext';
import {
  computeKpis,
  formatCurrency,
  latestOrders,
  lowStockProducts,
  ordersByStatus,
  salesByDay
} from '../core/dashboard';
import { Badge, EmptyState, ErrorText, GlassCard, PageHeader, Skeleton, SkeletonBlock, StatusBadge, ORDER_STATUS_LABELS } from '../design/ui';
import { CountUp, MotionItem } from '../design/motion';
import { resolveImageUrl } from '../core/storeApi';

const LOAD_ERROR = 'تعذر تحميل بيانات النظرة العامة، حاول مرة أخرى';
const STATUS_COLORS = {
  PENDING: '#F59E0B',
  PROCESSING: '#6366F1',
  SHIPPED: '#8B5CF6',
  DELIVERED: '#16A34A',
  CANCELLED: '#E11D48'
};
const CHART_SIZE = { width: 520, height: 240 };

/** Today's date in Arabic, shown next to the page title. */
export function todayLabel(now = new Date()) {
  return now.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Image paths of a product, whether the API sends an array, JSON text or a single path. */
export function productImages(product) {
  const raw = product?.images;
  let list = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      list = Array.isArray(parsed) ? parsed : [raw];
    } catch {
      list = [raw];
    }
  }
  const extra = [product?.imageUrl, product?.image];
  return [...list, ...extra].filter((value) => typeof value === 'string' && value.trim() !== '').map((value) => value.trim());
}

export function firstImage(product) {
  const [image] = productImages(product);
  return image ? resolveImageUrl(image) : '';
}

/** The product picture, or a package icon when there is none or it fails to load. */
function ProductThumb({ product }) {
  const src = firstImage(product);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={`لا توجد صورة لـ ${product.titleAr ?? product.titleEn ?? 'المنتج'}`}
        data-thumb="placeholder"
        className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-xl bg-primary/10 text-primary"
      >
        <Package aria-hidden="true" className="w-5 h-5" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={product.titleEn || product.titleAr || 'صورة المنتج'}
      onError={() => setFailed(true)}
      data-thumb="image"
      className="w-10 h-10 shrink-0 rounded-xl object-cover border border-border bg-surface-muted"
    />
  );
}

function Sparkline({ data, color, id }) {
  // newest on the left, like the sales chart (the dashboard reads right to left)
  const points = data.map((value, index) => ({ index, value })).reverse();
  return (
    <div className="h-10 w-24" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 96, height: 40 }}>
        <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.45} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function KpiCard({ id, label, value, trend, icon: Icon, format, color }) {
  return (
    <GlassCard tilt className="p-5 h-full" data-kpi={id}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-content-muted">{label}</p>
          <p className="mt-2 text-2xl font-bold text-content">
            <CountUp value={value} format={format} label={`${label}: ${format(value)}`} />
          </p>
        </div>
        <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-accent-gradient text-white shadow-glow">
          <Icon aria-hidden="true" className="w-5 h-5" />
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <span className="text-xs text-content-muted">آخر 7 أيام</span>
        <Sparkline data={trend} color={color} id={`spark-${id}`} />
      </div>
    </GlassCard>
  );
}

function KpiSkeleton() {
  return (
    <GlassCard className="p-5" aria-hidden="true">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-20 mt-3" />
      <Skeleton className="h-10 w-full mt-4" />
    </GlassCard>
  );
}

function SalesChart({ data, color }) {
  return (
    <ResponsiveContainer width="100%" height={240} initialDimension={CHART_SIZE}>
      <AreaChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: 8 }}>
        <defs>
          <linearGradient id="sales-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.1} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} reversed />
        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} orientation="right" width={48} />
        <Tooltip formatter={(value) => formatCurrency(value)} />
        <Area type="monotone" dataKey="total" name="المبيعات" stroke={color} strokeWidth={2.5} fill="url(#sales-fill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function StatusChart({ data }) {
  const rows = data.map((entry) => ({ ...entry, label: ORDER_STATUS_LABELS[entry.status] ?? entry.status }));
  return (
    <ResponsiveContainer width="100%" height={240} initialDimension={CHART_SIZE}>
      <BarChart data={rows} margin={{ top: 10, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.1} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} reversed />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} orientation="right" width={32} />
        <Tooltip />
        <Bar dataKey="count" name="عدد الطلبات" radius={[8, 8, 0, 0]}>
          {rows.map((entry) => (
            <Cell key={entry.status} fill={STATUS_COLORS[entry.status]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function Panel({ title, description, children, className = '', label }) {
  return (
    <GlassCard as="section" aria-label={label ?? title} className={`p-5 ${className}`}>
      <div className="mb-4">
        <h3 className="font-bold text-content">{title}</h3>
        {description && <p className="text-xs text-content-muted mt-0.5">{description}</p>}
      </div>
      {children}
    </GlassCard>
  );
}

export default function OverviewPage({ api, onNavigate }) {
  const { colors } = useTheme();
  const [data, setData] = useState({ products: [], orders: [], users: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [products, orders, users] = await Promise.all([
          api.list('/api/products'),
          api.list('/api/admin/orders'),
          api.list('/api/admin/users')
        ]);
        if (!active) return;
        setData({ products, orders, users });
        setError('');
      } catch (err) {
        if (active) setError(describeError(err, LOAD_ERROR));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [api]);

  const kpis = useMemo(() => computeKpis(data), [data]);
  const sales = useMemo(() => salesByDay(data.orders), [data.orders]);
  const statuses = useMemo(() => ordersByStatus(data.orders), [data.orders]);
  const recent = useMemo(() => latestOrders(data.orders), [data.orders]);
  const lowStock = useMemo(() => lowStockProducts(data.products), [data.products]);
  const today = useMemo(() => todayLabel(), []);
  const hasSales = sales.some((day) => day.total > 0);
  const count = (n) => Math.round(n).toLocaleString('en');

  const cards = [
    { id: 'products', label: 'المنتجات', icon: Package, format: count, ...kpis.products },
    { id: 'orders', label: 'الطلبات', icon: ShoppingCart, format: count, ...kpis.orders },
    { id: 'users', label: 'المستخدمون', icon: Users, format: count, ...kpis.users },
    { id: 'revenue', label: 'الإيرادات', icon: DollarSign, format: formatCurrency, ...kpis.revenue }
  ];

  return (
    <section aria-label="قسم النظرة العامة" className="space-y-6">
      <PageHeader title="نظرة عامة" description={`ملخص أداء المتجر — ${today}`} />
      <ErrorText>{error}</ErrorText>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading
          ? cards.map((card) => <KpiSkeleton key={card.id} />)
          : cards.map((card) => <KpiCard key={card.id} {...card} color={colors.primary} />)}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="المبيعات" description="آخر 14 يوماً (بدون الطلبات الملغاة)" className="xl:col-span-2" label="شارت المبيعات">
          {loading ? (
            <SkeletonBlock lines={5} label="جارٍ تحميل المبيعات" />
          ) : hasSales ? (
            <SalesChart data={sales} color={colors.primary} />
          ) : (
            <EmptyState icon={BarChart3} title="لا توجد مبيعات بعد" hint="ستظهر هنا مبيعات آخر أسبوعين." />
          )}
        </Panel>
        <Panel title="الطلبات حسب الحالة" label="شارت حالات الطلبات">
          {loading ? (
            <SkeletonBlock lines={5} label="جارٍ تحميل حالات الطلبات" />
          ) : data.orders.length > 0 ? (
            <StatusChart data={statuses} />
          ) : (
            <EmptyState icon={ShoppingCart} title="لا توجد طلبات بعد" />
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title="أحدث الطلبات" label="أحدث الطلبات">
          {loading ? (
            <SkeletonBlock lines={4} label="جارٍ تحميل أحدث الطلبات" />
          ) : recent.length === 0 ? (
            <EmptyState icon={ShoppingCart} title="لا توجد طلبات بعد" hint="ستظهر هنا الطلبات الجديدة فور وصولها." />
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((order, index) => (
                <MotionItem as="li" key={order.id} index={index} className="flex items-center gap-3 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-content truncate">{order.user?.name ?? order.userId ?? '-'}</p>
                    <p className="text-xs text-content-muted font-mono" dir="ltr">
                      {order.id}
                    </p>
                  </div>
                  <StatusBadge status={order.status} />
                  <span className="text-sm font-bold text-primary whitespace-nowrap">{formatCurrency(order.totalAmount)}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('orders')}
                    aria-label={`عرض الطلب ${order.id}`}
                    className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded"
                  >
                    عرض
                  </button>
                </MotionItem>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="منتجات قاربت على النفاد" description="الكمية 5 قطع أو أقل" label="منتجات قليلة المخزون">
          {loading ? (
            <SkeletonBlock lines={4} label="جارٍ تحميل المخزون" />
          ) : lowStock.length === 0 ? (
            <EmptyState icon={PackageCheck} title="المخزون بحالة جيدة" hint="لا يوجد منتج بكمية 5 قطع أو أقل." />
          ) : (
            <ul className="divide-y divide-border">
              {lowStock.map((product, index) => {
                return (
                  <MotionItem as="li" key={product.id} index={index} className="flex items-center gap-3 py-3">
                    <ProductThumb product={product} />
                    <p className="flex-1 min-w-0 text-sm font-semibold text-content truncate">{product.titleAr}</p>
                    <Badge tone={Number(product.stock) <= 0 ? 'danger' : 'warning'}>
                      <AlertTriangle aria-hidden="true" className="w-3 h-3" />
                      {Number(product.stock) <= 0 ? 'نفد' : `${product.stock} قطعة`}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => onNavigate?.('products', { query: product.titleAr })}
                      aria-label={`تعديل المخزون ${product.titleAr}`}
                      className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded"
                    >
                      تعديل
                    </button>
                  </MotionItem>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </section>
  );
}
