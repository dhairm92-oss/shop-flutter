import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, FilePlus2, FileText, KeyRound, Pencil, ShieldAlert, Trash2 } from 'lucide-react';
import { loadSession } from '../core/api';
import { describeError } from '../core/validation';
import { Badge, Button, Drawer, ErrorText, FIELD_CLASS, Field, GlassCard, INVALID_FIELD_CLASS, PageHeader, cx } from '../design/ui';
import { DataTable, Pagination, SearchInput, usePagination } from '../design/dataTable';
import { useToast } from '../design/feedback';

/** Kept for code that still reads the old colours; the page itself uses the design tokens. */
export const LEGAL_COLORS = {
  success: '#16A34A',
  error: '#E11D48',
  accent: '#4F46E5'
};

const LOAD_ERROR = 'تعذر تحميل المستندات القانونية، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const NO_TOKEN_TEXT = 'لا يوجد رمز مشرف محفوظ، سجل الدخول مرة أخرى';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PREVIEW_LENGTH = 90;

const EMPTY_FORM = { title: '', slug: '', content: '' };

export function maskToken(token) {
  if (!token) return '';
  return `••••${String(token).slice(-4)}`;
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('ar');
}

export function validateLegalForm(form) {
  const errors = {};
  const slug = form.slug.trim();
  if (form.title.trim() === '') errors.title = 'العنوان مطلوب';
  if (slug === '') errors.slug = 'المعرف مطلوب';
  else if (!SLUG_PATTERN.test(slug)) errors.slug = 'المعرف يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط';
  if (form.content.trim() === '') errors.content = 'المحتوى مطلوب';
  return errors;
}

function toPayload(form) {
  return {
    title: form.title.trim(),
    slug: form.slug.trim(),
    content: form.content.trim()
  };
}

/** First characters of a document, on one line, for the table. */
export function previewOf(content, length = PREVIEW_LENGTH) {
  const text = String(content ?? '').replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}

function TokenIndicator({ token }) {
  if (!token) {
    return (
      <Badge tone="danger" role="status">
        <ShieldAlert aria-hidden="true" className="w-3.5 h-3.5" />
        {NO_TOKEN_TEXT}
      </Badge>
    );
  }
  return (
    <Badge tone="success" role="status">
      <KeyRound aria-hidden="true" className="w-3.5 h-3.5" />
      <span dir="ltr">Authorization: Bearer {maskToken(token)}</span>
    </Badge>
  );
}

/** A centred glass confirmation window (rendered into <body>, closes on Escape). */
function DeleteConfirm({ document: doc, busy, onConfirm, onCancel }) {
  const reduce = useReducedMotion();
  const dialog = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onCancel} />
      <motion.div
        role="alertdialog"
        aria-modal="true"
        aria-label="تأكيد الحذف"
        initial={reduce ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16 }}
        className="relative w-full max-w-sm glass-panel rounded-2xl p-6 bg-surface/95"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-2xl bg-danger/10 text-danger">
            <AlertTriangle aria-hidden="true" className="w-5 h-5" />
          </span>
          <div>
            <p className="font-bold text-content">حذف المستند</p>
            <p className="mt-1 text-sm text-content-muted">هل تريد حذف المستند «{doc.title}» نهائياً؟ لا يمكن التراجع عن ذلك.</p>
          </div>
        </div>
        <div className="mt-6 flex gap-2 justify-end">
          <Button variant="secondary" onClick={onCancel} autoFocus>
            إلغاء
          </Button>
          <Button variant="danger" icon={Trash2} onClick={onConfirm} disabled={busy}>
            نعم، احذف
          </Button>
        </div>
      </motion.div>
    </div>
  );
  return typeof document !== 'undefined' && document.body ? createPortal(dialog, document.body) : dialog;
}

function LegalForm({ form, errors, editing, saving, onChange, onSubmit, onCancel }) {
  const bind = (field, id) => ({
    id,
    value: form[field],
    onChange: (event) => onChange(field, event.target.value),
    className: errors[field] ? cx(FIELD_CLASS, INVALID_FIELD_CLASS) : FIELD_CLASS,
    'aria-invalid': errors[field] ? 'true' : undefined,
    'aria-describedby': errors[field] ? `${id}-error` : undefined
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field id="legal-title" label="العنوان" error={errors.title}>
        <input type="text" {...bind('title', 'legal-title')} />
      </Field>
      <Field id="legal-slug" label="المعرف (Slug)" error={errors.slug} hint="أحرف إنجليزية صغيرة وأرقام وشرطات، مثل: return-policy">
        <input type="text" dir="ltr" {...bind('slug', 'legal-slug')} />
      </Field>
      <Field id="legal-content" label="المحتوى" error={errors.content}>
        <textarea rows={12} {...bind('content', 'legal-content')} />
      </Field>
      <p className="text-xs text-content-muted">{`${form.content.trim().length} حرف`}</p>
      <div className="flex gap-2 justify-end">
        <Button variant="secondary" onClick={onCancel}>
          إلغاء
        </Button>
        <Button type="submit" disabled={saving}>
          {editing ? 'حفظ التعديل' : 'إضافة المستند'}
        </Button>
      </div>
    </form>
  );
}

export default function LegalAdminPage({ api }) {
  const toast = useToast();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [token] = useState(() => loadSession()?.jwt ?? '');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const items = await api.list('/api/legal');
        if (active) setDocuments([...items]);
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

  const visibleDocuments = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return documents;
    return documents.filter((doc) =>
      [doc.title, doc.slug, doc.content].some((value) => String(value ?? '').toLowerCase().includes(needle))
    );
  }, [documents, query]);
  const paging = usePagination(visibleDocuments, { resetKey: query });

  const closeDrawer = () => {
    setDrawerOpen(false);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setEditingId(null);
  };

  const openCreate = () => {
    setError('');
    setFieldErrors({});
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDrawerOpen(true);
  };

  const startEdit = (doc) => {
    setError('');
    setFieldErrors({});
    setEditingId(doc.id);
    setForm({ title: doc.title ?? '', slug: doc.slug ?? '', content: doc.content ?? '' });
    setDrawerOpen(true);
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const errors = validateLegalForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    setError('');
    const isEdit = editingId !== null;
    try {
      const path = isEdit ? `/api/admin/legal/${editingId}` : '/api/admin/legal';
      await api.call(path, { method: isEdit ? 'PUT' : 'POST', body: toPayload(form) });
      closeDrawer();
      toast.success(isEdit ? 'تم تحديث المستند بنجاح' : 'تمت إضافة المستند بنجاح');
      setDocuments([...(await api.list('/api/legal'))]);
    } catch (err) {
      setError(describeError(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await api.call(`/api/admin/legal/${pendingDelete.id}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((doc) => doc.id !== pendingDelete.id));
      if (editingId === pendingDelete.id) closeDrawer();
      toast.success('تم حذف المستند بنجاح');
    } catch (err) {
      setError(describeError(err, ACTION_ERROR));
      toast.error('فشلت العملية');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const columns = [
    {
      key: 'title',
      header: 'العنوان',
      render: (doc) => (
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-xl bg-primary/10 text-primary">
            <FileText aria-hidden="true" className="w-4 h-4" />
          </span>
          <span className="font-semibold text-content">{doc.title}</span>
        </div>
      )
    },
    {
      key: 'slug',
      header: 'المعرف',
      render: (doc) => (
        <span className="font-mono text-xs text-primary" dir="ltr">
          {doc.slug}
        </span>
      )
    },
    { key: 'preview', header: 'مقتطف', className: 'text-content-muted text-xs max-w-sm', render: (doc) => previewOf(doc.content) },
    { key: 'updatedAt', header: 'آخر تعديل', className: 'whitespace-nowrap', render: (doc) => formatDate(doc.updatedAt) },
    {
      key: 'actions',
      header: 'إجراءات',
      render: (doc) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" icon={Pencil} onClick={() => startEdit(doc)} aria-label={`تعديل ${doc.title}`}>
            تعديل
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => setPendingDelete(doc)}
            aria-label={`حذف ${doc.title}`}
            className="text-danger hover:text-danger"
          >
            حذف
          </Button>
        </div>
      )
    }
  ];

  return (
    <section aria-label="قسم المستندات القانونية" className="space-y-6">
      <PageHeader
        title="السياسات والمستندات القانونية"
        description="الشروط وسياسة الخصوصية وغيرها من الصفحات التي يقرؤها العملاء في التطبيق."
        actions={
          <Button icon={FilePlus2} onClick={openCreate}>
            مستند جديد
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <TokenIndicator token={token} />
      </div>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">المستندات المنشورة</h3>
          <SearchInput label="بحث في المستندات" placeholder="ابحث بالعنوان أو المعرف أو النص" value={query} onChange={setQuery} />
        </div>
        <DataTable
          caption="المستندات القانونية"
          columns={columns}
          rows={paging.rows}
          loading={loading}
          emptyIcon={FileText}
          emptyTitle="لا توجد مستندات"
          emptyHint={documents.length > 0 ? 'لا يوجد مستند يطابق البحث.' : 'أضف أول مستند من زر "مستند جديد".'}
        />
        <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
      </GlassCard>

      <Drawer open={drawerOpen} title={editingId !== null ? 'تعديل المستند' : 'مستند جديد'} onClose={closeDrawer}>
        <LegalForm
          form={form}
          errors={fieldErrors}
          editing={editingId !== null}
          saving={saving}
          onChange={handleChange}
          onSubmit={handleSubmit}
          onCancel={closeDrawer}
        />
      </Drawer>

      {pendingDelete && (
        <DeleteConfirm
          document={pendingDelete}
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </section>
  );
}
