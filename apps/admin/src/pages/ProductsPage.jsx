import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { describeError, validateProductForm } from '../core/validation';
import {
  FILE_TOO_LARGE_CODE,
  resolveImageUrl,
  uploadStoreImage
} from '../core/storeApi';
import { useAdminToken } from '../core/adminToken';
import { compressImageFile } from './StoreItemsPage';
import { Badge, Button, Drawer, ErrorText, FIELD_CLASS, Field, GlassCard, INVALID_FIELD_CLASS, PageHeader, cx } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';
import { LOW_STOCK_THRESHOLD } from '../core/dashboard';

const LOAD_ERROR = 'تعذر تحميل المنتجات، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const UPLOAD_ERROR = 'تعذر رفع الصورة، حاول مرة أخرى';
const FILE_TOO_LARGE_ERROR = 'حجم الصورة كبير جداً، الحد الأقصى المسموح به هو 10 ميجابايت';
const TOKEN_REQUIRED_ERROR = 'أدخل رمز الأدمن أولاً لرفع الصورة';
const FAILED_TOAST = 'فشلت العملية';

const EMPTY_FORM = {
  titleAr: '',
  titleEn: '',
  descriptionAr: '',
  descriptionEn: '',
  price: '',
  stock: '',
  categoryId: '',
  imageUrl: ''
};

const STOCK_FILTERS = [
  { value: 'ALL', label: 'كل الكميات' },
  { value: 'IN', label: 'متوفر' },
  { value: 'LOW', label: 'كمية قليلة' },
  { value: 'OUT', label: 'نفد من المخزون' }
];

function parseImages(images) {
  if (Array.isArray(images)) return images;
  if (typeof images === 'string') {
    try {
      const parsed = JSON.parse(images);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toForm(product, fallbackCategoryId) {
  if (!product) return { ...EMPTY_FORM, categoryId: fallbackCategoryId };
  return {
    titleAr: product.titleAr ?? '',
    titleEn: product.titleEn ?? '',
    descriptionAr: product.descriptionAr ?? '',
    descriptionEn: product.descriptionEn ?? '',
    price: String(product.price ?? ''),
    stock: String(product.stock ?? ''),
    categoryId: product.categoryId ?? fallbackCategoryId,
    imageUrl: parseImages(product.images)[0] ?? ''
  };
}

function toPayload(form) {
  const imageUrl = form.imageUrl.trim();
  return {
    categoryId: form.categoryId,
    titleAr: form.titleAr.trim(),
    titleEn: form.titleEn.trim(),
    descriptionAr: form.descriptionAr.trim(),
    descriptionEn: form.descriptionEn.trim(),
    price: Number(form.price),
    stock: Number(form.stock),
    images: imageUrl ? [imageUrl] : []
  };
}

function uploadErrorText(error) {
  if (
    error?.status === 413 ||
    error?.code === FILE_TOO_LARGE_CODE ||
    error?.message === FILE_TOO_LARGE_CODE
  ) {
    return typeof error?.messageAr === 'string' && error.messageAr.trim() !== ''
      ? error.messageAr
      : FILE_TOO_LARGE_ERROR;
  }
  return error?.status ? `${UPLOAD_ERROR} (${error.message})` : UPLOAD_ERROR;
}

export function stockLevel(stock) {
  const amount = Number(stock);
  if (!Number.isFinite(amount) || amount <= 0) return 'OUT';
  return amount <= LOW_STOCK_THRESHOLD ? 'LOW' : 'IN';
}

function StockBadge({ stock }) {
  const level = stockLevel(stock);
  const tone = level === 'OUT' ? 'danger' : level === 'LOW' ? 'warning' : 'success';
  return (
    <Badge tone={tone} data-stock={level}>
      {stock} قطعة
    </Badge>
  );
}

function ProductForm({
  form,
  fieldErrors,
  categories,
  saving,
  uploading,
  uploadError,
  adminToken,
  error,
  onChange,
  onAdminTokenChange,
  onImageFile,
  onSubmit,
  onCancel
}) {
  const bind = (field, id) => ({
    value: form[field],
    onChange: (event) => onChange(field, event.target.value),
    className: fieldErrors[field] ? cx(FIELD_CLASS, INVALID_FIELD_CLASS) : FIELD_CLASS,
    'aria-invalid': fieldErrors[field] ? 'true' : undefined,
    'aria-describedby': fieldErrors[field] ? `${id}-error` : undefined
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Field id="product-title-ar" label="الاسم بالعربية" error={fieldErrors.titleAr}>
        <input id="product-title-ar" type="text" {...bind('titleAr', 'product-title-ar')} />
      </Field>
      <Field id="product-title-en" label="الاسم بالإنجليزية" error={fieldErrors.titleEn}>
        <input id="product-title-en" type="text" dir="ltr" {...bind('titleEn', 'product-title-en')} />
      </Field>
      <Field id="product-desc-ar" label="الوصف بالعربية">
        <textarea id="product-desc-ar" rows={3} {...bind('descriptionAr', 'product-desc-ar')} />
      </Field>
      <Field id="product-desc-en" label="الوصف بالإنجليزية">
        <textarea id="product-desc-en" rows={3} dir="ltr" {...bind('descriptionEn', 'product-desc-en')} />
      </Field>
      <Field id="product-price" label="السعر" error={fieldErrors.price}>
        <input id="product-price" type="number" step="0.01" min="0" {...bind('price', 'product-price')} />
      </Field>
      <Field id="product-stock" label="الكمية" error={fieldErrors.stock}>
        <input id="product-stock" type="number" step="1" min="0" {...bind('stock', 'product-stock')} />
      </Field>
      <Field id="product-category" label="التصنيف" error={fieldErrors.categoryId} className="md:col-span-2">
        <select id="product-category" {...bind('categoryId', 'product-category')}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.nameAr}
            </option>
          ))}
        </select>
      </Field>

      <GlassCard className="md:col-span-2 p-4 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-content">
          <ImagePlus aria-hidden="true" className="w-4 h-4 text-primary" />
          صورة المنتج
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field id="product-image" label="رابط الصورة">
            <input id="product-image" type="url" dir="ltr" {...bind('imageUrl', 'product-image')} />
          </Field>
          <Field id="product-admin-token" label="رمز الأدمن (لرفع الصور)">
            <input
              id="product-admin-token"
              type="password"
              dir="ltr"
              autoComplete="off"
              value={adminToken}
              onChange={(event) => onAdminTokenChange(event.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field id="product-image-file" label="رفع صورة" error={uploadError}>
            <input
              id="product-image-file"
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={onImageFile}
              className={cx(FIELD_CLASS, 'file:me-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-1 file:text-primary')}
            />
            {uploading && <p className="mt-1 text-xs text-content-muted">جارٍ رفع الصورة...</p>}
          </Field>
          {form.imageUrl.trim() && (
            <div className="flex items-end">
              <img
                src={resolveImageUrl(form.imageUrl)}
                alt="معاينة صورة المنتج"
                className="w-24 h-24 object-cover rounded-2xl border border-border shadow-soft"
              />
            </div>
          )}
        </div>
      </GlassCard>

      <ErrorText className="md:col-span-2">{error}</ErrorText>

      <div className="md:col-span-2 flex gap-2 justify-end">
        <Button variant="secondary" onClick={onCancel}>
          إلغاء
        </Button>
        <Button type="submit" disabled={saving || uploading}>
          حفظ
        </Button>
      </div>
    </form>
  );
}

export default function ProductsPage({ api, initialQuery = '' }) {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [adminToken, setAdminToken] = useAdminToken();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [loadedProducts, loadedCategories] = await Promise.all([
          api.list('/api/products'),
          api.list('/api/categories')
        ]);
        if (!active) return;
        setProducts([...loadedProducts]);
        setCategories([...loadedCategories]);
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

  const categoryNames = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category.nameAr])),
    [categories]
  );

  const visibleProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((product) => {
      if (categoryFilter !== 'ALL' && product.categoryId !== categoryFilter) return false;
      if (stockFilter !== 'ALL' && stockLevel(product.stock) !== stockFilter) return false;
      if (!needle) return true;
      return `${product.titleAr ?? ''} ${product.titleEn ?? ''}`.toLowerCase().includes(needle);
    });
  }, [products, query, categoryFilter, stockFilter]);

  const paging = usePagination(visibleProducts, { resetKey: `${query}|${categoryFilter}|${stockFilter}` });

  const openForm = (product) => {
    setFormError('');
    setFieldErrors({});
    setUploadError('');
    setEditing({
      id: product?.id ?? null,
      form: toForm(product, categories[0]?.id ?? '')
    });
  };

  const closeForm = () => {
    setEditing(null);
    setFormError('');
    setFieldErrors({});
    setUploadError('');
  };

  const changeField = (field, value) => {
    setEditing((prev) => (prev ? { ...prev, form: { ...prev.form, [field]: value } } : prev));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const { [field]: _removed, ...rest } = prev;
      return rest;
    });
  };

  // the shared admin token: the same one the store pages use
  const changeAdminToken = (value) => setAdminToken(value);

  // Same upload API and token header as before: POST /api/admin/uploads with x-admin-token.
  const handleImageFile = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const token = adminToken.trim();
    if (!token) {
      setUploadError(TOKEN_REQUIRED_ERROR);
      input.value = '';
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const prepared = await compressImageFile(file);
      const data = await uploadStoreImage(prepared, { token });
      const url = data?.url ?? data?.data?.url;
      if (!url) throw new Error('UPLOAD_URL_MISSING');
      changeField('imageUrl', url);
      toast.success('تم رفع الصورة');
    } catch (err) {
      setUploadError(uploadErrorText(err));
      toast.error(FAILED_TOAST);
    } finally {
      setUploading(false);
      input.value = '';
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving || uploading) return;
    const errors = validateProductForm(editing.form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    setFormError('');
    const isEdit = Boolean(editing.id);
    try {
      const path = isEdit ? `/api/products/${editing.id}` : '/api/products';
      await api.call(path, {
        method: isEdit ? 'PUT' : 'POST',
        body: toPayload(editing.form)
      });
      setProducts([...(await api.list('/api/products'))]);
      setEditing(null);
      toast.success(isEdit ? 'تم حفظ تعديلات المنتج' : 'تمت إضافة المنتج');
    } catch (err) {
      setFormError(describeError(err, ACTION_ERROR));
      toast.error(FAILED_TOAST);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    try {
      await api.call(`/api/products/${product.id}`, { method: 'DELETE' });
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      setError('');
      toast.success('تم حذف المنتج');
    } catch (err) {
      setError(describeError(err, ACTION_ERROR));
      toast.error(FAILED_TOAST);
    }
  };

  const columns = [
    {
      key: 'image',
      header: 'الصورة',
      render: (product) => {
        const image = parseImages(product.images)[0];
        return image ? (
          <img
            src={resolveImageUrl(image)}
            alt={product.titleEn}
            className="w-12 h-12 object-cover rounded-xl border border-border shadow-soft"
          />
        ) : (
          <span className="flex w-12 h-12 items-center justify-center rounded-xl bg-surface-muted text-content-muted" aria-hidden="true">
            <Package className="w-5 h-5" />
          </span>
        );
      }
    },
    { key: 'titleAr', header: 'الاسم بالعربية', className: 'font-semibold text-content' },
    { key: 'titleEn', header: 'الاسم بالإنجليزية', className: 'text-content-muted' },
    {
      key: 'category',
      header: 'التصنيف',
      render: (product) => {
        const name = categoryNames[product.categoryId];
        return name ? <Badge tone="neutral">{name}</Badge> : null;
      }
    },
    {
      key: 'price',
      header: 'السعر',
      className: 'font-bold text-primary whitespace-nowrap',
      render: (product) => `${Number(product.price).toFixed(2)} ر.س`
    },
    { key: 'stock', header: 'المخزون', render: (product) => <StockBadge stock={product.stock} /> },
    {
      key: 'actions',
      header: 'إجراءات',
      render: (product) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" icon={Pencil} onClick={() => openForm(product)} aria-label={`تعديل ${product.titleAr}`}>
            تعديل
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => handleDelete(product)}
            aria-label={`حذف ${product.titleAr}`}
            className="text-danger hover:text-danger"
          >
            حذف
          </Button>
        </div>
      )
    }
  ];

  return (
    <section aria-label="قسم المنتجات" className="space-y-6">
      <PageHeader
        title="المنتجات"
        description="كل منتجات المتجر في مكان واحد: الصورة والتصنيف والسعر والمخزون."
        actions={
          <Button icon={Plus} onClick={() => openForm(null)}>
            إضافة منتج
          </Button>
        }
      />

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة المنتجات الحالية</h3>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <SearchInput label="بحث عن منتج" placeholder="ابحث بالاسم" value={query} onChange={setQuery} />
            <select
              aria-label="فلتر التصنيف"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className={cx(FIELD_CLASS, 'sm:w-44')}
            >
              <option value="ALL">كل التصنيفات</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameAr}
                </option>
              ))}
            </select>
            <select
              aria-label="فلتر المخزون"
              value={stockFilter}
              onChange={(event) => setStockFilter(event.target.value)}
              className={cx(FIELD_CLASS, 'sm:w-40')}
            >
              {STOCK_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <DataTable
          caption="قائمة المنتجات"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={Package}
          emptyTitle="لا توجد منتجات"
          emptyHint={products.length > 0 ? 'لا يوجد منتج يطابق البحث أو الفلاتر.' : 'أضف أول منتج من زر "إضافة منتج".'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={Boolean(editing)} title={editing?.id ? 'تعديل المنتج' : 'منتج جديد'} onClose={closeForm}>
        {editing && (
          <ProductForm
            form={editing.form}
            fieldErrors={fieldErrors}
            categories={categories}
            saving={saving}
            uploading={uploading}
            uploadError={uploadError}
            adminToken={adminToken}
            error={formError}
            onChange={changeField}
            onAdminTokenChange={changeAdminToken}
            onImageFile={handleImageFile}
            onSubmit={handleSave}
            onCancel={closeForm}
          />
        )}
      </Drawer>
    </section>
  );
}
