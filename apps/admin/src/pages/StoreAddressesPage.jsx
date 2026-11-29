import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Smartphone, Star, Trash2 } from 'lucide-react';
import { Badge, Button, ErrorText, GlassCard, PageHeader, Skeleton } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { CountUp } from '../design/motion';
import { useToast } from '../design/feedback';
import { useAdminToken } from '../core/adminToken';
import { deleteStoreAddress, listStoreAddresses } from '../core/storeApi';
import { AdminTokenCard } from './StoreCategoriesPage';

const LOAD_ERROR = 'تعذر تحميل العناوين، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';
const NOT_FOUND_ERROR = 'لم يعد هذا العنوان موجوداً';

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

export function titleOf(address) {
  return address.title || '-';
}

/** Totals for the summary cards: addresses, devices that saved one and the default ones. */
export function summarizeAddresses(addresses) {
  const list = Array.isArray(addresses) ? addresses : [];
  const devices = new Set(list.map((address) => address.deviceId).filter(Boolean));
  const defaults = list.filter((address) => address.isDefault).length;
  return { addresses: list.length, devices: devices.size, defaults };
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

export default function StoreAddressesPage() {
  const toast = useToast();
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listStoreAddresses({ token: sentToken })
      .then((next) => {
        if (!active) return;
        setAddresses(next);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setAddresses([]);
        setError(messageFor(err, LOAD_ERROR));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sentToken]);

  const handleDelete = async (address) => {
    try {
      await deleteStoreAddress(address.id, { token: sentToken });
      setAddresses((prev) => prev.filter((entry) => entry.id !== address.id));
      setError('');
      toast.success('تم حذف العنوان');
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setConfirmId(null);
    }
  };

  const summary = useMemo(() => summarizeAddresses(addresses), [addresses]);
  const visibleAddresses = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return addresses;
    return addresses.filter((address) =>
      [address.deviceId, address.title, address.fullAddress].some((value) =>
        String(value ?? '').toLowerCase().includes(needle)
      )
    );
  }, [addresses, query]);
  const paging = usePagination(visibleAddresses, { resetKey: query });

  const columns = [
    {
      key: 'device',
      header: 'معرف الجهاز',
      render: (address) => (
        <span className="inline-flex items-center gap-2">
          <Smartphone aria-hidden="true" className="w-4 h-4 text-content-muted" />
          <span className="font-mono text-xs" dir="ltr">
            {address.deviceId}
          </span>
        </span>
      )
    },
    {
      key: 'title',
      header: 'الاسم',
      render: (address) => (
        <span className="inline-flex items-center gap-2 font-semibold text-content">
          {titleOf(address)}
          {address.isDefault ? <Badge tone="accent">افتراضي</Badge> : null}
        </span>
      )
    },
    { key: 'full', header: 'العنوان', render: (address) => <span className="text-content">{address.fullAddress || '-'}</span> },
    { key: 'date', header: 'التاريخ', className: 'whitespace-nowrap', render: (address) => formatDate(address.createdAt) },
    {
      key: 'actions',
      header: 'الإجراءات',
      render: (address) =>
        confirmId === address.id ? (
          <div className="flex items-center gap-2" role="group" aria-label={`تأكيد حذف ${titleOf(address)}`}>
            <span className="text-xs text-danger font-medium">هل تريد حذف هذا العنوان؟</span>
            <Button variant="danger" size="sm" onClick={() => handleDelete(address)}>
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
            onClick={() => setConfirmId(address.id)}
            aria-label={`حذف ${titleOf(address)} - ${address.deviceId}`}
            className="text-danger hover:text-danger"
          >
            حذف
          </Button>
        )
    }
  ];

  return (
    <section aria-label="عناوين المتجر" className="space-y-6">
      <PageHeader title="عناوين المتجر" description="عناوين التوصيل التي حفظها زوار التطبيق من أجهزتهم." />

      <AdminTokenCard id="store-addresses-token" value={token} onChange={setToken} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="إجمالي العناوين" icon={MapPin} loading={loading}>
          <CountUp value={summary.addresses} label={`إجمالي العناوين: ${summary.addresses}`} />
        </SummaryCard>
        <SummaryCard label="الأجهزة" icon={Smartphone} loading={loading}>
          <CountUp value={summary.devices} label={`الأجهزة: ${summary.devices}`} />
        </SummaryCard>
        <SummaryCard label="العناوين الافتراضية" icon={Star} loading={loading}>
          <CountUp value={summary.defaults} label={`العناوين الافتراضية: ${summary.defaults}`} />
        </SummaryCard>
      </div>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة العناوين</h3>
          <SearchInput label="بحث في العناوين" placeholder="ابحث بمعرف الجهاز أو الاسم أو العنوان" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="عناوين المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={MapPin}
          emptyTitle={error ? 'تعذر عرض العناوين' : 'لا توجد عناوين بعد'}
          emptyHint={
            error
              ? 'تحقق من رمز الأدمن ثم حاول مرة أخرى.'
              : addresses.length > 0
                ? 'لا يوجد عنوان يطابق البحث.'
                : 'ستظهر هنا العناوين التي يحفظها الزوار من التطبيق.'
          }
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>
    </section>
  );
}
