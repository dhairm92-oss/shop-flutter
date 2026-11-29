import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
import { Badge, Button, Drawer, ErrorText, FIELD_CLASS, Field, GlassCard, PageHeader } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';
import { useAdminToken } from '../core/adminToken';
import { AdminTokenCard } from './StoreCategoriesPage';
import {
  createStoreSize,
  deleteStoreSize,
  listStoreItems,
  listStoreSizes,
  updateStoreSize
} from '../core/storeApi';

const LOAD_ERROR = 'تعذر تحميل الأحجام، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';
const TITLE_ERROR = 'يرجى إدخال اسم الحجم';
const ITEM_ERROR = 'يرجى اختيار المنتج';
const ORDER_ERROR = 'الترتيب يجب أن يكون رقماً صحيحاً من 0 فأكثر';
const DUPLICATE_ERROR = 'هذا الحجم موجود مسبقاً لهذا المنتج';
const NOT_FOUND_ERROR = 'لم يعد هذا الحجم أو المنتج موجوداً';

function messageFor(error, fallback) {
  if (error?.status === 401 || error?.status === 403) return TOKEN_ERROR;
  if (error?.status === 409) return DUPLICATE_ERROR;
  if (error?.status === 404) return NOT_FOUND_ERROR;
  return fallback;
}

function itemName(item) {
  return item?.regularFitSlogan ?? item?.title ?? item?.name ?? item?.id ?? '';
}

/** Empty means "put it last"; anything else must be a whole number of 0 or more. */
function parseOrder(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return { ok: true, value: undefined };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  return { ok: true, value: Number(trimmed) };
}

function sortSizes(list) {
  return list
    .slice()
    .sort(
      (a, b) =>
        String(a.itemTitle ?? '').localeCompare(String(b.itemTitle ?? '')) ||
        String(a.itemId).localeCompare(String(b.itemId)) ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
}

export default function StoreSizesPage() {
  const toast = useToast();
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [sizes, setSizes] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [itemId, setItemId] = useState('');
  const [title, setTitle] = useState('');
  const [order, setOrder] = useState('');
  const [confirmId, setConfirmId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const itemTitles = useMemo(() => new Map(items.map((item) => [item.id, itemName(item)])), [items]);

  const load = useCallback(
    () => Promise.all([listStoreSizes({ token: sentToken }), listStoreItems({ token: sentToken })]),
    [sentToken]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .then(([nextSizes, nextItems]) => {
        if (!active) return;
        setSizes(sortSizes(nextSizes));
        setItems(nextItems.slice());
        setError('');
      })
      .catch((err) => {
        if (active) setError(messageFor(err, LOAD_ERROR));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  const reload = async () => {
    const [nextSizes, nextItems] = await load();
    setSizes(sortSizes(nextSizes));
    setItems(nextItems.slice());
  };

  const titleOfItem = (size) => size.itemTitle || itemTitles.get(size.itemId) || size.itemId;

  const visibleSizes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sizes;
    return sizes.filter((size) => {
      const owner = size.itemTitle || itemTitles.get(size.itemId) || '';
      return `${owner} ${size.title}`.toLowerCase().includes(needle);
    });
  }, [sizes, query, itemTitles]);
  const paging = usePagination(visibleSizes, { resetKey: query });

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditing(null);
    setItemId('');
    setTitle('');
    setOrder('');
    setFormError('');
  };

  const openCreate = () => {
    setConfirmId(null);
    setEditing(null);
    setItemId(items[0]?.id ?? '');
    setTitle('');
    setOrder('');
    setFormError('');
    setDrawerOpen(true);
  };

  const startEdit = (size) => {
    setConfirmId(null);
    setError('');
    setFormError('');
    setEditing(size);
    setItemId(size.itemId);
    setTitle(size.title ?? '');
    setOrder(String(size.sortOrder ?? ''));
    setDrawerOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = title.trim();
    if (!editing && !itemId) {
      setFormError(ITEM_ERROR);
      return;
    }
    if (trimmed === '') {
      setFormError(TITLE_ERROR);
      return;
    }
    const parsed = parseOrder(order);
    if (!parsed.ok) {
      setFormError(ORDER_ERROR);
      return;
    }
    const payload = { title: trimmed };
    if (parsed.value !== undefined) payload.sortOrder = parsed.value;

    setSaving(true);
    setFormError('');
    const isEdit = Boolean(editing);
    try {
      if (isEdit) await updateStoreSize(editing.id, payload, { token: sentToken });
      else await createStoreSize(itemId, payload, { token: sentToken });
      await reload();
      closeDrawer();
      toast.success(isEdit ? 'تم حفظ الحجم' : 'تمت إضافة الحجم');
    } catch (err) {
      setFormError(messageFor(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (size) => {
    try {
      await deleteStoreSize(size.id, { token: sentToken });
      setSizes((prev) => prev.filter((entry) => entry.id !== size.id));
      if (editing?.id === size.id) closeDrawer();
      setError('');
      toast.success('تم حذف الحجم');
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setConfirmId(null);
    }
  };

  const label = (size) => `${size.title} - ${titleOfItem(size)}`;

  const columns = [
    {
      key: 'item',
      header: 'المنتج',
      render: (size) => <span className="font-medium text-content">{titleOfItem(size)}</span>
    },
    {
      key: 'title',
      header: 'الحجم',
      render: (size) => (
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-xl bg-accent/10 text-accent">
            <Ruler aria-hidden="true" className="w-4 h-4" />
          </span>
          <span className="font-semibold text-content" dir="ltr">
            {size.title}
          </span>
        </div>
      )
    },
    {
      key: 'sortOrder',
      header: 'الترتيب',
      render: (size) => <Badge>{size.sortOrder ?? 0}</Badge>
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      render: (size) =>
        confirmId === size.id ? (
          <div className="flex items-center gap-2" role="group" aria-label={`تأكيد حذف ${label(size)}`}>
            <span className="text-xs text-danger font-medium">هل تريد حذف هذا الحجم؟</span>
            <Button variant="danger" size="sm" onClick={() => handleDelete(size)}>
              نعم
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmId(null)}>
              إلغاء
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" icon={Pencil} onClick={() => startEdit(size)} aria-label={`تعديل ${label(size)}`}>
              تعديل
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={() => setConfirmId(size.id)}
              aria-label={`حذف ${label(size)}`}
              className="text-danger hover:text-danger"
            >
              حذف
            </Button>
          </div>
        )
    }
  ];

  return (
    <section aria-label="أحجام المتجر" className="space-y-6">
      <PageHeader
        title="أحجام المتجر"
        description="المقاسات التي تظهر في صفحة تفاصيل المنتج في التطبيق."
        actions={
          <Button icon={Plus} onClick={openCreate}>
            إضافة حجم
          </Button>
        }
      />

      <AdminTokenCard id="store-size-token" value={token} onChange={setToken} />

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة الأحجام</h3>
          <SearchInput label="بحث في الأحجام" placeholder="ابحث بالمنتج أو الحجم" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="أحجام المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={Ruler}
          emptyTitle="لا توجد أحجام بعد"
          emptyHint={sizes.length > 0 ? 'لا يوجد حجم يطابق البحث.' : 'أضف أول حجم من زر "إضافة حجم".'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={drawerOpen} title={editing ? 'تعديل الحجم' : 'إضافة حجم جديد'} onClose={closeDrawer} width="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field id="store-size-item" label="المنتج">
            <select
              id="store-size-item"
              value={itemId}
              disabled={Boolean(editing)}
              onChange={(event) => setItemId(event.target.value)}
              className={FIELD_CLASS}
            >
              {!editing && items.length === 0 && <option value="">لا توجد منتجات</option>}
              {editing && !itemTitles.has(editing.itemId) && (
                <option value={editing.itemId}>{titleOfItem(editing)}</option>
              )}
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {itemName(item)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="store-size-title" label="اسم الحجم">
            <input
              id="store-size-title"
              type="text"
              dir="ltr"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field id="store-size-order" label="الترتيب" hint="اتركه فارغاً ليُضاف الحجم في آخر القائمة.">
            <input
              id="store-size-order"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={order}
              onChange={(event) => setOrder(event.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <ErrorText>{formError}</ErrorText>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={closeDrawer}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {editing ? 'حفظ التعديل' : 'إضافة الحجم'}
            </Button>
          </div>
        </form>
      </Drawer>
    </section>
  );
}
