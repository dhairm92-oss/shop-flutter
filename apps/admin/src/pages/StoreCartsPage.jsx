import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Smartphone, Trash2 } from 'lucide-react';
import { Badge, Button, ErrorText, GlassCard, PageHeader, Skeleton } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { CountUp } from '../design/motion';
import { useToast } from '../design/feedback';
import { useAdminToken } from '../core/adminToken';
import { deleteStoreCart, listStoreCarts } from '../core/storeApi';
import { AdminTokenCard } from './StoreCategoriesPage';

const LOAD_ERROR = 'تعذر تحميل السلات، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';
const NOT_FOUND_ERROR = 'لم يعد هذا العنصر موجوداً في السلة';

function messageFor(error, fallback) {
  if (error?.status === 401 || error?.status === 403) return TOKEN_ERROR;
  if (error?.status === 404) return NOT_FOUND_ERROR;
  return fallback;
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

export function titleOf(line) {
  return line.itemTitle || line.itemId || '-';
}

/** Totals for the summary cards: lines, pieces and the devices that have a cart. */
export function summarizeCarts(lines) {
  const list = Array.isArray(lines) ? lines : [];
  const devices = new Set(list.map((line) => line.deviceId).filter(Boolean));
  const pieces = list.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  return { lines: list.length, pieces, devices: devices.size };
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

export default function StoreCartsPage() {
  const toast = useToast();
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listStoreCarts({ token: sentToken })
      .then((next) => {
        if (!active) return;
        setLines(next);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setLines([]);
        setError(messageFor(err, LOAD_ERROR));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sentToken]);

  const handleDelete = async (line) => {
    try {
      await deleteStoreCart(line.id, { token: sentToken });
      setLines((prev) => prev.filter((entry) => entry.id !== line.id));
      setError('');
      toast.success('تم حذف العنصر من السلة');
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setConfirmId(null);
    }
  };

  const summary = useMemo(() => summarizeCarts(lines), [lines]);
  const visibleLines = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return lines;
    return lines.filter((line) =>
      [line.deviceId, titleOf(line), line.size].some((value) => String(value ?? '').toLowerCase().includes(needle))
    );
  }, [lines, query]);
  const paging = usePagination(visibleLines, { resetKey: query });

  const columns = [
    {
      key: 'device',
      header: 'معرف الجهاز',
      render: (line) => (
        <span className="inline-flex items-center gap-2">
          <Smartphone aria-hidden="true" className="w-4 h-4 text-content-muted" />
          <span className="font-mono text-xs" dir="ltr">
            {line.deviceId}
          </span>
        </span>
      )
    },
    {
      key: 'item',
      header: 'المنتج',
      render: (line) => <span className="font-semibold text-content">{titleOf(line)}</span>
    },
    { key: 'size', header: 'الحجم', render: (line) => <span dir="ltr">{line.size || '-'}</span> },
    { key: 'quantity', header: 'الكمية', render: (line) => <Badge>{line.quantity}</Badge> },
    { key: 'date', header: 'التاريخ', className: 'whitespace-nowrap', render: (line) => formatDate(line.createdAt) },
    {
      key: 'actions',
      header: 'الإجراءات',
      render: (line) =>
        confirmId === line.id ? (
          <div className="flex items-center gap-2" role="group" aria-label={`تأكيد حذف ${titleOf(line)}`}>
            <span className="text-xs text-danger font-medium">هل تريد حذف هذا العنصر؟</span>
            <Button variant="danger" size="sm" onClick={() => handleDelete(line)}>
              نعم
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmId(null)}>
              إلغاء
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => setConfirmId(line.id)}
            aria-label={`حذف ${titleOf(line)} - ${line.deviceId}`}
            className="text-danger hover:text-danger"
          >
            حذف
          </Button>
        )
    }
  ];

  return (
    <section aria-label="سلات المتجر" className="space-y-6">
      <PageHeader title="سلات المتجر" description="العناصر التي أضافها زوار التطبيق إلى السلة من أجهزتهم." />

      <AdminTokenCard id="store-carts-token" value={token} onChange={setToken} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="عناصر السلات" icon={ShoppingBag} loading={loading}>
          <CountUp value={summary.lines} label={`عناصر السلات: ${summary.lines}`} />
        </SummaryCard>
        <SummaryCard label="إجمالي القطع" icon={ShoppingBag} loading={loading}>
          <CountUp value={summary.pieces} label={`إجمالي القطع: ${summary.pieces}`} />
        </SummaryCard>
        <SummaryCard label="الأجهزة" icon={Smartphone} loading={loading}>
          <CountUp value={summary.devices} label={`الأجهزة: ${summary.devices}`} />
        </SummaryCard>
      </div>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">محتوى السلات</h3>
          <SearchInput label="بحث في السلات" placeholder="ابحث بمعرف الجهاز أو المنتج" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="سلات المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={ShoppingBag}
          emptyTitle={error ? 'تعذر عرض السلات' : 'لا توجد سلات بعد'}
          emptyHint={
            error
              ? 'تحقق من رمز الأدمن ثم حاول مرة أخرى.'
              : lines.length > 0
                ? 'لا يوجد عنصر يطابق البحث.'
                : 'ستظهر هنا العناصر التي يضيفها الزوار إلى السلة.'
          }
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>
    </section>
  );
}
