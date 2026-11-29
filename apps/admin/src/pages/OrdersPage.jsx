import React, { useEffect, useMemo, useState } from 'react';
import { Eye, MapPin, ShoppingCart } from 'lucide-react';
import { describeError } from '../core/validation';
import { Badge, Button, Drawer, ErrorText, FIELD_CLASS, GlassCard, PageHeader, StatusBadge, cx } from '../design/ui';
import { DataTable, FilterChips, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';

const ORDER_STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const STATUS_LABELS = {
  ALL: 'كل الطلبات',
  PENDING: 'قيد الانتظار',
  PROCESSING: 'قيد التجهيز',
  SHIPPED: 'تم الشحن',
  DELIVERED: 'تم التسليم',
  CANCELLED: 'ملغي'
};
const FILTERS = ['ALL', ...ORDER_STATUSES].map((status) => ({ value: status, label: STATUS_LABELS[status] }));

const LOAD_ERROR = 'تعذر تحميل الطلبات، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const PAYMENT_TONES = { PAID: 'success', PENDING: 'warning', FAILED: 'danger', REFUNDED: 'neutral' };

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

function matchesQuery(order, query) {
  if (!query) return true;
  return [order.id, order.user?.name, order.user?.email, order.userId].some((value) =>
    String(value ?? '').toLowerCase().includes(query)
  );
}

function OrderDetails({ order }) {
  const items = Array.isArray(order.items) ? order.items : [];
  const address = order.address ?? null;

  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={order.status} />
        <Badge tone={PAYMENT_TONES[order.paymentStatus] ?? 'neutral'}>{order.paymentStatus}</Badge>
        <span className="ms-auto font-bold text-primary">{Number(order.totalAmount).toFixed(2)} ر.س</span>
      </div>
      <div>
        <p className="font-semibold mb-2 text-content">المنتجات</p>
        {items.length === 0 ? (
          <p className="text-content-muted">لا توجد منتجات مسجلة لهذا الطلب</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.id ?? `${item.productId}-${item.size}-${item.color}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
              >
                <span>
                  {item.product?.titleAr ?? item.productId} × {item.quantity}
                  {item.size ? ` — ${item.size}` : ''}
                  {item.color ? ` / ${item.color}` : ''}
                </span>
                {item.unitPrice !== undefined && (
                  <span className="font-semibold whitespace-nowrap">{Number(item.unitPrice).toFixed(2)} ر.س</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="font-semibold mb-2 text-content flex items-center gap-1">
          <MapPin aria-hidden="true" className="w-4 h-4 text-primary" />
          عنوان التوصيل
        </p>
        {address ? (
          <p className="text-content-muted">
            {[address.title, address.city, address.street, address.phone].filter(Boolean).join('، ')}
          </p>
        ) : (
          <p className="text-content-muted">لا يوجد عنوان مسجل لهذا الطلب</p>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage({ api }) {
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [updatingIds, setUpdatingIds] = useState([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const items = await api.list('/api/admin/orders');
        if (active) setOrders(items);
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

  const visibleOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => (filter === 'ALL' || order.status === filter) && matchesQuery(order, needle));
  }, [orders, filter, query]);
  const paging = usePagination(visibleOrders, { resetKey: `${filter}|${query}` });
  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedId) ?? null,
    [orders, selectedId]
  );

  const handleStatusChange = async (orderId, status) => {
    if (updatingIds.includes(orderId)) return;
    setUpdatingIds((prev) => [...prev, orderId]);
    try {
      await api.call(`/api/admin/orders/${orderId}/status`, { method: 'PATCH', body: { status } });
      setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, status } : order)));
      setError('');
      toast.success('تم تحديث حالة الطلب', STATUS_LABELS[status]);
    } catch (err) {
      setError(describeError(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setUpdatingIds((prev) => prev.filter((id) => id !== orderId));
    }
  };

  const columns = [
    {
      key: 'id',
      header: 'رقم الطلب',
      render: (order) => (
        <span className="font-mono text-xs font-semibold" dir="ltr">
          {order.id}
        </span>
      )
    },
    { key: 'customer', header: 'العميل', className: 'font-semibold text-content', render: (order) => order.user?.name ?? order.userId },
    {
      key: 'total',
      header: 'الإجمالي',
      className: 'font-bold text-primary whitespace-nowrap',
      render: (order) => `${Number(order.totalAmount).toFixed(2)} ر.س`
    },
    { key: 'date', header: 'التاريخ', className: 'whitespace-nowrap', render: (order) => formatDate(order.createdAt) },
    {
      key: 'payment',
      header: 'حالة الدفع',
      render: (order) => <Badge tone={PAYMENT_TONES[order.paymentStatus] ?? 'neutral'}>{order.paymentStatus}</Badge>
    },
    { key: 'status', header: 'الحالة', render: (order) => <StatusBadge status={order.status} /> },
    {
      key: 'update',
      header: 'تحديث الحالة',
      render: (order) => (
        <select
          aria-label={`تحديث حالة الطلب ${order.id}`}
          value={order.status}
          disabled={updatingIds.includes(order.id)}
          onChange={(event) => handleStatusChange(order.id, event.target.value)}
          className={cx(FIELD_CLASS, 'w-40 py-1.5')}
        >
          {ORDER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      )
    },
    {
      key: 'details',
      header: 'التفاصيل',
      render: (order) => (
        <Button
          variant="ghost"
          size="sm"
          icon={Eye}
          onClick={() => setSelectedId(order.id)}
          aria-label={`عرض تفاصيل الطلب ${order.id}`}
        >
          عرض التفاصيل
        </Button>
      )
    }
  ];

  return (
    <section aria-label="قسم الطلبات" className="space-y-6">
      <PageHeader title="الطلبات" description="تابع طلبات العملاء وحدّث حالتها." />
      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col gap-3 p-4 border-b border-border">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <h3 className="font-bold text-base text-content">إدارة طلبات المتجر</h3>
            <SearchInput label="بحث في الطلبات" placeholder="ابحث برقم الطلب أو اسم العميل" value={query} onChange={setQuery} />
          </div>
          <FilterChips label="فلاتر حالة الطلب" options={FILTERS} value={filter} onChange={setFilter} />
        </div>
        <DataTable
          caption="قائمة الطلبات"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={ShoppingCart}
          emptyTitle="لا توجد طلبات"
          emptyHint={orders.length > 0 ? 'لا يوجد طلب يطابق البحث أو الحالة المختارة.' : 'ستظهر هنا الطلبات فور وصولها.'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={Boolean(selectedOrder)} title="تفاصيل الطلب" onClose={() => setSelectedId(null)} width="max-w-lg">
        {selectedOrder && (
          <>
            <p className="font-mono text-xs text-content-muted mb-4" dir="ltr">
              {selectedOrder.id}
            </p>
            <OrderDetails order={selectedOrder} />
            <div className="mt-6 flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedId(null)}>
                إغلاق التفاصيل
              </Button>
            </div>
          </>
        )}
      </Drawer>
    </section>
  );
}
