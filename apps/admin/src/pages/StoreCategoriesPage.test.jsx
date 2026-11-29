import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreCategoriesPage, { readStoreToken, writeStoreToken } from './StoreCategoriesPage';
import { ToastProvider } from '../design/feedback';

let categories;

function installFetch({ status = 200 } = {}) {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (status !== 200) {
      return { ok: false, status, json: async () => ({ message: 'unauthorized' }) };
    }
    if (method === 'GET') {
      return { ok: true, status: 200, json: async () => ({ categories }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  });
}

function callsWith(method) {
  return globalThis.fetch.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === method);
}

function renderPage() {
  return render(
    <ToastProvider>
      <StoreCategoriesPage />
    </ToastProvider>
  );
}

describe('StoreCategoriesPage', () => {
  let confirmSpy;

  beforeEach(() => {
    localStorage.clear();
    categories = [{ id: 'c1', name: 'Men' }];
    installFetch();
    confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reads and writes the store admin token in localStorage', () => {
    expect(readStoreToken()).toBe('');
    writeStoreToken('abc');
    expect(localStorage.getItem('admin_token')).toBe('abc');
    expect(readStoreToken()).toBe('abc');
  });

  it('lists the categories in a table with a loading skeleton first', async () => {
    renderPage();
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('جارٍ التحميل...');
    expect(await screen.findByText('Men')).toBeTruthy();
    expect(document.querySelector('thead').className).toContain('sticky');
  });

  it('keeps the admin token in a shared access card and in localStorage', async () => {
    renderPage();
    await screen.findByText('Men');
    expect(screen.getByText('أدخل الرمز للمتابعة')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('رمز الأدمن'), { target: { value: 'tok' } });
    expect(localStorage.getItem('admin_token')).toBe('tok');
    expect(screen.getByText('الرمز محفوظ')).toBeTruthy();
    await waitFor(() => expect(callsWith('GET')).toHaveLength(2));
    expect(await screen.findByText('Men')).toBeTruthy();
    expect(callsWith('GET')[1][1].headers['x-admin-token']).toBe('tok');
  });

  it('creates a category from the drawer and sends the admin token', async () => {
    localStorage.setItem('store_admin_token', 'tok');
    renderPage();
    await screen.findByText('Men');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة تصنيف' }));
    const drawer = screen.getByRole('dialog', { name: 'إضافة تصنيف جديد' });
    fireEvent.change(within(drawer).getByLabelText('اسم التصنيف'), { target: { value: 'Women' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'إضافة التصنيف' }));

    await waitFor(() => expect(callsWith('POST')).toHaveLength(1));
    const [url, options] = callsWith('POST')[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/categories$/);
    expect(JSON.parse(options.body)).toEqual({ name: 'Women' });
    expect(options.headers['x-admin-token']).toBe('tok');
    expect(await screen.findByText('تمت إضافة التصنيف')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks for a name before sending', async () => {
    renderPage();
    await screen.findByText('Men');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة تصنيف' }));
    fireEvent.click(screen.getByRole('button', { name: 'إضافة التصنيف' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('يرجى إدخال اسم التصنيف');
    expect(callsWith('POST')).toHaveLength(0);
  });

  it('edits a category with PUT', async () => {
    renderPage();
    await screen.findByText('Men');

    fireEvent.click(screen.getByRole('button', { name: 'تعديل Men' }));
    expect(screen.getByRole('dialog', { name: 'تعديل التصنيف' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('اسم التصنيف'), { target: { value: 'Boys' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ التعديل' }));

    await waitFor(() => expect(callsWith('PUT')).toHaveLength(1));
    expect(String(callsWith('PUT')[0][0])).toMatch(/\/api\/admin\/store\/categories\/c1$/);
  });

  it('deletes after an inline confirmation without window.confirm', async () => {
    renderPage();
    await screen.findByText('Men');

    fireEvent.click(screen.getByRole('button', { name: 'حذف Men' }));
    const confirm = screen.getByRole('group', { name: 'تأكيد حذف Men' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'نعم' }));

    await waitFor(() => expect(screen.queryByText('Men')).toBeNull());
    expect(callsWith('DELETE')).toHaveLength(1);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('تم حذف التصنيف')).toBeTruthy();
  });

  it('cancels the delete confirmation without calling the API', async () => {
    renderPage();
    await screen.findByText('Men');

    fireEvent.click(screen.getByRole('button', { name: 'حذف Men' }));
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));

    expect(screen.getByText('Men')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'حذف Men' })).toBeTruthy();
    expect(callsWith('DELETE')).toHaveLength(0);
  });

  it('searches and paginates the categories', async () => {
    categories = Array.from({ length: 13 }, (_, index) => ({ id: `c${index}`, name: `Group ${index + 1}` }));
    renderPage();
    expect(await screen.findByText('Group 1')).toBeTruthy();
    expect(screen.queryByText('Group 11')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'الصفحة التالية' }));
    expect(screen.getByText('Group 11')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('بحث في تصنيفات المتجر'), { target: { value: 'group 3' } });
    expect(screen.getByText('Group 3')).toBeTruthy();
    expect(screen.queryByText('Group 11')).toBeNull();
  });

  it('explains a rejected token', async () => {
    installFetch({ status: 401 });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('رمز الأدمن غير صحيح أو مفقود');
  });

  it('explains why a category with products cannot be deleted', async () => {
    renderPage();
    await screen.findByText('Men');
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ error: 'Category still has items' }) }));

    fireEvent.click(screen.getByRole('button', { name: 'حذف Men' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'تأكيد حذف Men' })).getByRole('button', { name: 'نعم' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('لا يمكن حذف هذا التصنيف لأنه يحتوي على منتجات');
    expect(screen.getByText('Men')).toBeTruthy();
  });

  it('explains a duplicate name when saving', async () => {
    renderPage();
    await screen.findByText('Men');
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ error: 'Category already exists' }) }));
    fireEvent.click(screen.getByRole('button', { name: 'إضافة تصنيف' }));
    fireEvent.change(screen.getByLabelText('اسم التصنيف'), { target: { value: 'Men' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة التصنيف' }));
    expect(await screen.findByText('يوجد تصنيف بهذا الاسم مسبقاً')).toBeTruthy();
  });
});
