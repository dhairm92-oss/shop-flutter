import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FolderTree, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Drawer, ErrorText, FIELD_CLASS, Field, GlassCard, PageHeader } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';
import { loadAdminToken, saveAdminToken, useAdminToken } from '../core/adminToken';

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000';

const LOAD_ERROR = 'تعذر تحميل التصنيفات، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';
const NAME_ERROR = 'يرجى إدخال اسم التصنيف';
const HAS_ITEMS_ERROR = 'لا يمكن حذف هذا التصنيف لأنه يحتوي على منتجات. انقل منتجاته إلى تصنيف آخر أو احذفها أولاً.';
const DUPLICATE_ERROR = 'يوجد تصنيف بهذا الاسم مسبقاً';
const NOT_FOUND_ERROR = 'لم يعد هذا التصنيف موجوداً';

/** Kept for older imports: both read and write the one shared admin token. */
export function readStoreToken() {
  return loadAdminToken();
}

export function writeStoreToken(token) {
  saveAdminToken(token);
}

/** The store admin token (x-admin-token) used by the store pages, in a glass card. */
export function AdminTokenCard({ id, value, onChange, hint = 'يُرسل مع كل طلب كترويسة x-admin-token ويُحفظ في هذا المتصفح.' }) {
  return (
    <GlassCard className="p-5">
      <div className="flex flex-col md:flex-row md:items-end gap-4">
        <div className="flex items-center gap-3 md:w-64 shrink-0">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-primary/10 text-primary">
            <KeyRound aria-hidden="true" className="w-5 h-5" />
          </span>
          <div>
            <p className="font-semibold text-sm text-content">الوصول إلى المتجر</p>
            <p className="text-xs text-content-muted">{value ? 'الرمز محفوظ' : 'أدخل الرمز للمتابعة'}</p>
          </div>
        </div>
        <Field id={id} label="رمز الأدمن" hint={hint} className="flex-1">
          <input
            id={id}
            type="password"
            dir="ltr"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={FIELD_CLASS}
          />
        </Field>
      </div>
    </GlassCard>
  );
}

async function callApi(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-admin-token'] = token;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(data?.message ?? ACTION_ERROR);
    error.status = response.status;
    throw error;
  }
  return data;
}

function toCategories(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.categories)) return data.categories;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function messageFor(error, fallback, conflict = DUPLICATE_ERROR) {
  if (error?.status === 401 || error?.status === 403) return TOKEN_ERROR;
  if (error?.status === 409) return conflict;
  if (error?.status === 404) return NOT_FOUND_ERROR;
  return fallback;
}

export default function StoreCategoriesPage() {
  const toast = useToast();
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const reload = useCallback(async () => {
    setCategories(toCategories(await callApi('/api/store/categories', { token: sentToken })));
  }, [sentToken]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    callApi('/api/store/categories', { token: sentToken })
      .then((data) => {
        if (!active) return;
        setCategories(toCategories(data));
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
  }, [sentToken]);

  const visibleCategories = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return categories;
    return categories.filter((category) => String(category.name ?? '').toLowerCase().includes(needle));
  }, [categories, query]);
  const paging = usePagination(visibleCategories, { resetKey: query });

  // setToken saves the shared token, so every other page sees it too.
  const handleToken = (next) => setToken(next);

  const closeDrawer = () => {
    setDrawerOpen(false);
    setName('');
    setEditingId(null);
    setFormError('');
  };

  const openCreate = () => {
    setConfirmId(null);
    setName('');
    setEditingId(null);
    setFormError('');
    setDrawerOpen(true);
  };

  const startEdit = (category) => {
    setError('');
    setFormError('');
    setConfirmId(null);
    setEditingId(category.id);
    setName(category.name ?? '');
    setDrawerOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (trimmed === '') {
      setFormError(NAME_ERROR);
      return;
    }
    setSaving(true);
    setFormError('');
    const isEdit = Boolean(editingId);
    try {
      const path = isEdit ? `/api/admin/store/categories/${editingId}` : '/api/admin/store/categories';
      await callApi(path, { method: isEdit ? 'PUT' : 'POST', body: { name: trimmed }, token: sentToken });
      await reload();
      closeDrawer();
      toast.success(isEdit ? 'تم حفظ التصنيف' : 'تمت إضافة التصنيف');
    } catch (err) {
      setFormError(messageFor(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category) => {
    try {
      await callApi(`/api/admin/store/categories/${category.id}`, { method: 'DELETE', token: sentToken });
      setCategories((prev) => prev.filter((item) => item.id !== category.id));
      if (editingId === category.id) closeDrawer();
      setError('');
      toast.success('تم حذف التصنيف');
    } catch (err) {
      const message = messageFor(err, ACTION_ERROR, HAS_ITEMS_ERROR);
      setError(message);
      toast.error(message);
    } finally {
      setConfirmId(null);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'الاسم',
      render: (category) => (
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-xl bg-accent/10 text-accent">
            <FolderTree aria-hidden="true" className="w-4 h-4" />
          </span>
          <span className="font-semibold text-content">{category.name}</span>
        </div>
      )
    },
    {
      key: 'actions',
      header: 'الإجراءات',
      render: (category) =>
        confirmId === category.id ? (
          <div className="flex items-center gap-2" role="group" aria-label={`تأكيد حذف ${category.name}`}>
            <span className="text-xs text-danger font-medium">هل تريد حذف هذا التصنيف؟</span>
            <Button variant="danger" size="sm" onClick={() => handleDelete(category)}>
              نعم
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmId(null)}>
              إلغاء
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" icon={Pencil} onClick={() => startEdit(category)} aria-label={`تعديل ${category.name}`}>
              تعديل
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={() => setConfirmId(category.id)}
              aria-label={`حذف ${category.name}`}
              className="text-danger hover:text-danger"
            >
              حذف
            </Button>
          </div>
        )
    }
  ];

  return (
    <section aria-label="تصنيفات المتجر" className="space-y-6">
      <PageHeader
        title="تصنيفات المتجر"
        description="أقسام واجهة المتجر التي تظهر كأزرار في الصفحة الرئيسية للتطبيق."
        actions={
          <Button icon={Plus} onClick={openCreate}>
            إضافة تصنيف
          </Button>
        }
      />

      <AdminTokenCard id="store-category-token" value={token} onChange={handleToken} />

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة تصنيفات المتجر</h3>
          <SearchInput label="بحث في تصنيفات المتجر" placeholder="ابحث باسم التصنيف" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="تصنيفات المتجر"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={FolderTree}
          emptyTitle="لا توجد تصنيفات بعد"
          emptyHint={categories.length > 0 ? 'لا يوجد تصنيف يطابق البحث.' : 'أضف أول تصنيف من زر "إضافة تصنيف".'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={drawerOpen} title={editingId ? 'تعديل التصنيف' : 'إضافة تصنيف جديد'} onClose={closeDrawer} width="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field id="store-category-name" label="اسم التصنيف">
            <input
              id="store-category-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <ErrorText>{formError}</ErrorText>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={closeDrawer}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {editingId ? 'حفظ التعديل' : 'إضافة التصنيف'}
            </Button>
          </div>
        </form>
      </Drawer>
    </section>
  );
}
