import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { describeError } from '../core/validation';
import { Badge, Button, Drawer, ErrorText, FIELD_CLASS, Field, GlassCard, PageHeader } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';

const LOAD_ERROR = 'تعذر تحميل التصنيفات، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const INVALID_FORM = 'يرجى إدخال الاسم بالعربية والإنجليزية';
const FAILED_TOAST = 'فشلت العملية';

const EMPTY_FORM = { nameAr: '', nameEn: '', slug: '' };

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toPayload(form) {
  const nameEn = form.nameEn.trim();
  return {
    nameAr: form.nameAr.trim(),
    nameEn,
    slug: form.slug.trim() || slugify(nameEn)
  };
}

function isValidPayload(payload) {
  return payload.nameAr !== '' && payload.nameEn !== '' && payload.slug !== '';
}

function countProducts(category, products) {
  if (products.length > 0) {
    return products.filter((product) => product.categoryId === category.id).length;
  }
  return category._count?.products ?? 0;
}

export default function CategoriesPage({ api }) {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [loadedCategories, loadedProducts] = await Promise.all([
          api.list('/api/categories'),
          api.list('/api/products')
        ]);
        if (!active) return;
        setCategories([...loadedCategories]);
        setProducts([...loadedProducts]);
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

  const counts = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, countProducts(category, products)])),
    [categories, products]
  );

  const visibleCategories = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return categories;
    return categories.filter((category) =>
      [category.nameAr, category.nameEn, category.slug].some((value) => String(value ?? '').toLowerCase().includes(needle))
    );
  }, [categories, query]);

  const paging = usePagination(visibleCategories, { resetKey: query });

  const updateField = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError('');
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError('');
    setDrawerOpen(true);
  };

  const startEdit = (category) => {
    setFormError('');
    setEditingId(category.id);
    setForm({ nameAr: category.nameAr ?? '', nameEn: category.nameEn ?? '', slug: category.slug ?? '' });
    setDrawerOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const payload = toPayload(form);
    if (!isValidPayload(payload)) {
      setFormError(INVALID_FORM);
      return;
    }
    setSaving(true);
    setFormError('');
    const isEdit = Boolean(editingId);
    try {
      const path = isEdit ? `/api/categories/${editingId}` : '/api/categories';
      await api.call(path, { method: isEdit ? 'PUT' : 'POST', body: payload });
      setCategories([...(await api.list('/api/categories'))]);
      closeDrawer();
      toast.success(isEdit ? 'تم حفظ التصنيف' : 'تمت إضافة القسم');
    } catch (err) {
      setFormError(describeError(err, ACTION_ERROR));
      toast.error(FAILED_TOAST);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category) => {
    try {
      await api.call(`/api/categories/${category.id}`, { method: 'DELETE' });
      setCategories((prev) => prev.filter((item) => item.id !== category.id));
      if (editingId === category.id) closeDrawer();
      setError('');
      toast.success('تم حذف التصنيف');
    } catch (err) {
      setError(describeError(err, ACTION_ERROR));
      toast.error(FAILED_TOAST);
    }
  };

  const columns = [
    { key: 'nameAr', header: 'الاسم بالعربية', className: 'font-semibold text-content' },
    { key: 'nameEn', header: 'الاسم بالإنجليزية', className: 'text-content-muted' },
    {
      key: 'slug',
      header: 'المعرف',
      render: (category) => (
        <span className="font-mono text-xs text-primary" dir="ltr">
          {category.slug}
        </span>
      )
    },
    {
      key: 'count',
      header: 'عدد المنتجات',
      render: (category) => (
        <Badge tone={(counts[category.id] ?? 0) > 0 ? 'accent' : 'neutral'} aria-label={`عدد منتجات ${category.nameAr}`}>
          {counts[category.id] ?? 0}
        </Badge>
      )
    },
    {
      key: 'actions',
      header: 'إجراءات',
      render: (category) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" icon={Pencil} onClick={() => startEdit(category)} aria-label={`تعديل ${category.nameAr}`}>
            تعديل
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => handleDelete(category)}
            aria-label={`حذف ${category.nameAr}`}
            className="text-danger hover:text-danger"
          >
            حذف
          </Button>
        </div>
      )
    }
  ];

  return (
    <section aria-label="قسم التصنيفات" className="space-y-6">
      <PageHeader
        title="التصنيفات"
        description="أقسام المتجر التي تظهر في التطبيق وصفحة المنتجات."
        actions={
          <Button icon={Plus} onClick={openCreate}>
            إضافة قسم جديد
          </Button>
        }
      />

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة الأقسام والتصنيفات</h3>
          <SearchInput label="بحث في التصنيفات" placeholder="ابحث بالاسم أو المعرف" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="قائمة التصنيفات"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={Tags}
          emptyTitle="لا توجد تصنيفات"
          emptyHint={categories.length > 0 ? 'لا يوجد تصنيف يطابق البحث.' : 'أضف أول قسم من زر "إضافة قسم جديد".'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={drawerOpen} title={editingId ? 'تعديل التصنيف' : 'إضافة قسم جديد'} onClose={closeDrawer} width="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field id="category-name-ar" label="اسم القسم بالعربية">
            <input id="category-name-ar" type="text" value={form.nameAr} onChange={updateField('nameAr')} className={FIELD_CLASS} />
          </Field>
          <Field id="category-name-en" label="اسم القسم بالإنجليزية">
            <input
              id="category-name-en"
              type="text"
              dir="ltr"
              value={form.nameEn}
              onChange={updateField('nameEn')}
              className={FIELD_CLASS}
            />
          </Field>
          <Field id="category-slug" label="المعرف (Slug)" hint="يُنشأ تلقائياً من الاسم الإنجليزي إذا تُرك فارغاً.">
            <input id="category-slug" type="text" dir="ltr" value={form.slug} onChange={updateField('slug')} className={FIELD_CLASS} />
          </Field>
          <ErrorText>{formError}</ErrorText>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={closeDrawer}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {editingId ? 'حفظ التعديل' : 'إضافة القسم'}
            </Button>
          </div>
        </form>
      </Drawer>
    </section>
  );
}
