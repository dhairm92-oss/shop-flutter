import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, Receipt, Smartphone } from 'lucide-react';
import { Badge, ErrorText, GlassCard, PageHeader, Skeleton } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { CountUp } from '../design/motion';
import { useAdminToken } from '../core/adminToken';
import { listStoreOrders, updateStoreOrderCourier, updateStoreOrderStatus } from '../core/storeApi';
import { AdminTokenCard } from './StoreCategoriesPage';

const LOAD_ERROR = 'تعذر تحميل الطلبات، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';

const METHOD_LABELS = { card: 'بطاقة', cash: 'نقداً', pay: 'Pay' };
const STATUS_ERROR = 'تعذر تحديث حالة الطلب، حاول مرة أخرى';
const COURIER_ERROR = 'تعذر حفظ بيانات المندوب، تأكد من رقم الهاتف وحاول مرة أخرى';

/** The steps of an order, in the order the app shows them (Packing, Picked, In Transit, Delivered). */
export const ORDER_STATUS_LABELS = {
  PLACED: 'تم الطلب',
  PACKING: 'قيد التجهيز',
  PICKED: 'تم الاستلام',
  IN_TRANSIT: 'في الطريق',
  DELIVERED: 'تم التسليم',
  CANCELLED: 'ملغي'
};

export function methodLabel(method) {
  return METHOD_LABELS[method] ?? method ?? '-';
}

function messageFor(error) {
  return error?.status === 401 || error?.status === 403 ? TOKEN_ERROR : LOAD_ERROR;
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

export function formatMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '-';
  return `$ ${number.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** The items of an order as one line of text: "Regular Fit Black (M) x2, ...". */
export function itemsText(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) return '-';
  return items.map((line) => `${line.title}${line.size ? ` (${line.size})` : ''} x${line.quantity}`).join('، ');
}

/** Totals for the summary cards: orders, money taken and the devices that ordered. */
export function summarizeOrders(orders) {
  const list = Array.isArray(orders) ? orders : [];
  const devices = new Set(list.map((order) => order.deviceId).filter(Boolean));
  const revenue = list.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  return { orders: list.length, revenue: Math.round(revenue * 100) / 100, devices: devices.size };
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

/** The courier of one order: a name and a phone number the customer sees in the app (Track Order). */
function CourierCell({ order, onSave }) {
  const short = String(order.id).slice(0, 8);
  const [name, setName] = useState(order.courierName ?? '');
  const [phone, setPhone] = useState(order.courierPhone ?? '');
  const changed = name.trim() !== (order.courierName ?? '') || phone.trim() !== (order.courierPhone ?? '');
  const field = 'rounded-xl border border-border bg-surface px-2 py-1 text-sm text-content w-32';
  return (
    <div className="flex items-center gap-2">
      <input
        aria-label={`اسم المندوب ${short}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="اسم المندوب"
        className={field}
      />
      <input
        aria-label={`هاتف المندوب ${short}`}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        placeholder="+970..."
        dir="ltr"
        className={field}
      />
      <button
        type="button"
        aria-label={`حفظ المندوب ${short}`}
        disabled={!changed}
        onClick={() => onSave(order, { name: name.trim(), phone: phone.trim() })}
        className="rounded-xl border border-border px-3 py-1 text-sm text-content disabled:opacity-40"
      >
        حفظ
      </button>
    </div>
  );
}

export default function StoreOrdersPage() {
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    listStoreOrders({ token: sentToken })
      .then((next) => {
        if (!active) return;
        setOrders(next);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setOrders([]);
        setError(messageFor(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sentToken]);

  function changeStatus(order, status) {
    const previous = order.status;
    setError('');
    setOrders((list) => list.map((entry) => (entry.id === order.id ? { ...entry, status } : entry)));
    updateStoreOrderStatus(order.id, status, { token: sentToken }).catch((err) => {
      setOrders((list) => list.map((entry) => (entry.id === order.id ? { ...entry, status: previous } : entry)));
      setError(err?.status === 401 || err?.status === 403 ? TOKEN_ERROR : STATUS_ERROR);
    });
  }

  function saveCourier(order, courier) {
    const previous = { courierName: order.courierName ?? '', courierPhone: order.courierPhone ?? '' };
    setError('');
    setOrders((list) =>
      list.map((entry) => (entry.id === order.id ? { ...entry, courierName: courier.name, courierPhone: courier.phone } : entry))
    );
    updateStoreOrderCourier(order.id, courier, { token: sentToken }).catch((err) => {
      setOrders((list) => list.map((entry) => (entry.id === order.id ? { ...entry, ...previous } : entry)));
      setError(err?.status === 401 || err?.status === 403 ? TOKEN_ERROR : COURIER_ERROR);
    });
  }

  const summary = useMemo(() => summarizeOrders(orders), [orders]);
  const visibleOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return orders;
    return orders.filter((order) =>
      [order.id, order.deviceId, itemsText(order), methodLabel(order.paymentMethod)].some((value) =>
        String(value ?? '').toLowerCase().includes(needle)
      )
    );
  }, [orders, query]);
  const paging = usePagination(visibleOrders, { resetKey: query });

  const columns = [
    {
      key: 'id',
      header: 'رقم الطلب',
      render: (order) => (
        <span className="font-mono text-xs" dir="ltr">
          {String(order.id).slice(0, 8)}
        </span>
      )
    },
    {
      key: 'device',
      header: 'معرف الجهاز',
      render: (order) => (
        <span className="inline-flex items-center gap-2">
          <Smartphone aria-hidden="true" className="w-4 h-4 text-content-muted" />
          <span className="font-mono text-xs" dir="ltr">
            {order.deviceId}
          </span>
        </span>
      )
    },
    { key: 'items', header: 'المنتجات', render: (order) => <span className="text-content">{itemsText(order)}</span> },
    { key: 'method', header: 'الدفع', render: (order) => <Badge>{methodLabel(order.paymentMethod)}</Badge> },
    {
      key: 'status',
      header: 'الحالة',
      render: (order) => (
        <select
          aria-label={`حالة الطلب ${String(order.id).slice(0, 8)}`}
          value={order.status ?? 'PLACED'}
          onChange={(event) => changeStatus(order, event.target.value)}
          className="rounded-xl border border-border bg-surface px-2 py-1 text-sm text-content"
        >
          {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )
    },
    {
      key: 'courier',
      header: 'المندوب',
      render: (order) => <CourierCell key={`${order.id}-${order.courierName}-${order.courierPhone}`} order={order} onSave={saveCourier} />
    },
    {
      key: 'total',
      header: 'الإجمالي',
      className: 'whitespace-nowrap',
      render: (order) => (
        <span className="font-semibold text-content" dir="ltr">
          {formatMoney(order.total)}
        </span>
      )
    },
    { key: 'date', header: 'التاريخ', className: 'whitespace-nowrap', render: (order) => formatDate(order.createdAt) }
  ];

  return (
    <section aria-label="طلبات المتجر" className="space-y-6">
      <PageHeader title="طلبات المتجر" description="الطلبات التي أكدها زوار التطبيق من سلتهم." />

      <AdminTokenCard id="store-orders-token" value={token} onChange={setToken} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="عدد الطلبات" icon={Receipt} loading={loading}>
          <CountUp value={summary.orders} label={`عدد الطلبات: ${summary.orders}`} />
        </SummaryCard>
        <SummaryCard label="إجمالي المبيعات" icon={Banknote} loading={loading}>
          <span dir="ltr">{formatMoney(summary.revenue)}</span>
        </SummaryCard>
        <SummaryCard label="الأجهزة" icon={Smartphone} loading={loading}>
          <CountUp value={summary.devices} label={`الأجهزة: ${summary.devices}`} />
        </SummaryCard>
      </div>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">سجل الطلبات</h3>
          <SearchInput label="بحث في الطلبات" placeholder="ابحث برقم الطلب أو الجهاز أو المنتج" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="طلبات المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={Receipt}
          emptyTitle={error ? 'تعذر عرض الطلبات' : 'لا توجد طلبات بعد'}
          emptyHint={
            error
              ? 'تحقق من رمز الأدمن ثم حاول مرة أخرى.'
              : orders.length > 0
                ? 'لا يوجد طلب يطابق البحث.'
                : 'ستظهر هنا الطلبات التي يؤكدها الزوار من التطبيق.'
          }
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>
    </section>
  );
}
