import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import LegalAdminPage, { maskToken, previewOf, validateLegalForm } from './LegalAdminPage';
import { ToastProvider } from '../design/feedback';

const DOCS = [
  { id: '1', slug: 'terms', title: 'الشروط والأحكام', content: 'x', updatedAt: '2024-01-01T00:00:00Z' },
  { id: '2', slug: 'privacy', title: 'سياسة الخصوصية', content: 'نحن نحمي بياناتك الشخصية', updatedAt: '2024-02-01T00:00:00Z' }
];

function makeApi() {
  return {
    list: vi.fn().mockResolvedValue(DOCS),
    call: vi.fn().mockResolvedValue({})
  };
}

function renderPage(api) {
  return render(
    <ToastProvider>
      <LegalAdminPage api={api} />
    </ToastProvider>
  );
}

function openCreate() {
  fireEvent.click(screen.getByRole('button', { name: 'مستند جديد' }));
  return screen.getByRole('dialog', { name: 'مستند جديد' });
}

describe('LegalAdminPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('admin_session', JSON.stringify({ jwt: 'test-token' }));
  });

  afterEach(() => {
    cleanup();
  });

  it('masks tokens, validates the form values and previews long content', () => {
    expect(maskToken('test-token')).toBe('••••oken');
    expect(maskToken('')).toBe('');
    expect(validateLegalForm({ title: '', slug: 'Bad Slug', content: '' })).toEqual({
      title: 'العنوان مطلوب',
      slug: expect.any(String),
      content: 'المحتوى مطلوب'
    });
    expect(previewOf('  سطر\n\nثاني  ')).toBe('سطر ثاني');
    expect(previewOf('a'.repeat(100), 10)).toBe(`${'a'.repeat(10)}…`);
  });

  it('lists documents in a table and shows the masked token', async () => {
    renderPage(makeApi());
    expect(await screen.findByText('الشروط والأحكام')).toBeInTheDocument();
    expect(screen.getByText('privacy')).toBeInTheDocument();
    expect(screen.getByText('نحن نحمي بياناتك الشخصية')).toBeInTheDocument();
    expect(screen.getByText(/Authorization: Bearer ••••oken/)).toBeInTheDocument();
    expect(document.querySelector('thead').className).toContain('sticky');
  });

  it('warns when no token is stored', async () => {
    localStorage.clear();
    renderPage(makeApi());
    expect(await screen.findByText(/لا يوجد رمز مشرف محفوظ/)).toBeInTheDocument();
  });

  it('searches by title, slug or content', async () => {
    renderPage(makeApi());
    await screen.findByText('الشروط والأحكام');
    fireEvent.change(screen.getByLabelText('بحث في المستندات'), { target: { value: 'بيانات' } });
    expect(screen.getByText('سياسة الخصوصية')).toBeInTheDocument();
    expect(screen.queryByText('الشروط والأحكام')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('بحث في المستندات'), { target: { value: 'zzz' } });
    expect(screen.getByText('لا توجد مستندات')).toBeInTheDocument();
  });

  it('validates the form in the drawer before sending', async () => {
    const api = makeApi();
    renderPage(api);
    await screen.findByText('الشروط والأحكام');
    const drawer = openCreate();
    fireEvent.click(within(drawer).getByRole('button', { name: 'إضافة المستند' }));
    expect(await screen.findByText('العنوان مطلوب')).toBeInTheDocument();
    expect(screen.getByLabelText('العنوان')).toHaveAttribute('aria-invalid', 'true');
    expect(api.call).not.toHaveBeenCalled();
  });

  it('creates a document from the drawer and shows a toast', async () => {
    const api = makeApi();
    renderPage(api);
    await screen.findByText('الشروط والأحكام');
    openCreate();
    expect(document.activeElement).toBe(screen.getByLabelText('العنوان'));
    fireEvent.change(screen.getByLabelText('العنوان'), { target: { value: 'سياسة الكوكيز' } });
    fireEvent.change(screen.getByLabelText('المعرف (Slug)'), { target: { value: 'cookies' } });
    fireEvent.change(screen.getByLabelText('المحتوى'), { target: { value: 'نص' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة المستند' }));
    expect(await screen.findByText('تمت إضافة المستند بنجاح')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.call).toHaveBeenCalledWith('/api/admin/legal', {
      method: 'POST',
      body: { title: 'سياسة الكوكيز', slug: 'cookies', content: 'نص' }
    });
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('updates an existing document from the drawer', async () => {
    const api = makeApi();
    renderPage(api);
    await screen.findByText('الشروط والأحكام');
    fireEvent.click(screen.getByRole('button', { name: 'تعديل الشروط والأحكام' }));
    expect(screen.getByRole('dialog', { name: 'تعديل المستند' })).toBeInTheDocument();
    expect(screen.getByLabelText('المعرف (Slug)')).toHaveValue('terms');
    fireEvent.change(screen.getByLabelText('المحتوى'), { target: { value: 'جديد' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ التعديل' }));
    expect(await screen.findByText('تم تحديث المستند بنجاح')).toBeInTheDocument();
    expect(api.call).toHaveBeenCalledWith('/api/admin/legal/1', {
      method: 'PUT',
      body: { title: 'الشروط والأحكام', slug: 'terms', content: 'جديد' }
    });
  });

  it('deletes only after confirmation and can be cancelled', async () => {
    const api = makeApi();
    renderPage(api);
    await screen.findByText('الشروط والأحكام');

    fireEvent.click(screen.getByRole('button', { name: 'حذف الشروط والأحكام' }));
    const confirm = screen.getByRole('alertdialog', { name: 'تأكيد الحذف' });
    expect(confirm).toHaveTextContent('«الشروط والأحكام»');
    fireEvent.click(within(confirm).getByRole('button', { name: 'إلغاء' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.call).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'حذف الشروط والأحكام' }));
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'حذف الشروط والأحكام' }));
    fireEvent.click(screen.getByRole('button', { name: 'نعم، احذف' }));
    await waitFor(() =>
      expect(api.call).toHaveBeenCalledWith('/api/admin/legal/1', { method: 'DELETE' })
    );
    expect(await screen.findByText('تم حذف المستند بنجاح')).toBeInTheDocument();
    expect(screen.queryByText('الشروط والأحكام')).not.toBeInTheDocument();
  });

  it('shows an error when loading fails', async () => {
    const api = { list: vi.fn().mockRejectedValue(new Error('x')), call: vi.fn() };
    renderPage(api);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows an error toast and keeps the drawer open when saving fails', async () => {
    const api = makeApi();
    api.call.mockRejectedValue(Object.assign(new Error('Slug already exists'), { status: 400 }));
    renderPage(api);
    await screen.findByText('الشروط والأحكام');
    openCreate();
    fireEvent.change(screen.getByLabelText('العنوان'), { target: { value: 'مكرر' } });
    fireEvent.change(screen.getByLabelText('المعرف (Slug)'), { target: { value: 'terms' } });
    fireEvent.change(screen.getByLabelText('المحتوى'), { target: { value: 'نص' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة المستند' }));
    expect(await screen.findByText('فشلت العملية')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Slug already exists');
    expect(screen.getByRole('dialog', { name: 'مستند جديد' })).toBeInTheDocument();
  });
});
