import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreSizesPage from './StoreSizesPage';
import { ToastProvider } from '../design/feedback';

let sizes;
let items;
let failWith;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const path = String(url);
    if (failWith) {
      return { ok: false, status: failWith.status, json: async () => failWith.body };
    }
    if (method === 'GET' && path.endsWith('/api/admin/store/sizes')) {
      return { ok: true, status: 200, json: async () => ({ sizes }) };
    }
    if (method === 'GET' && path.endsWith('/api/store/items')) {
      return { ok: true, status: 200, json: async () => ({ data: items }) };
    }
    return { ok: true, status: method === 'POST' ? 201 : 200, json: async () => ({ size: { id: 'new' } }) };
  });
}

function callsWith(method) {
  return globalThis.fetch.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === method);
}

function renderPage() {
  return render(
    <ToastProvider>
      <StoreSizesPage />
    </ToastProvider>
  );
}

describe('StoreSizesPage', () => {
  let confirmSpy;

  beforeEach(() => {
    localStorage.clear();
    failWith = null;
    items = [
      { id: 'i1', regularFitSlogan: 'Black Tee' },
      { id: 'i2', regularFitSlogan: 'Blue Hoodie' }
    ];
    sizes = [
      { id: 's1', itemId: 'i1', itemTitle: 'Black Tee', title: 'S', sortOrder: 0 },
      { id: 's2', itemId: 'i1', itemTitle: 'Black Tee', title: 'M', sortOrder: 1 }
    ];
    installFetch();
    confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows a table of sizes with their item and title', async () => {
    renderPage();
    const table = await screen.findByRole('table');
    await within(table).findByText('S');
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1]).getByText('Black Tee')).toBeTruthy();
    expect(within(rows[1]).getByText('S')).toBeTruthy();
    expect(within(rows[2]).getByText('M')).toBeTruthy();
  });

  it('adds a size for the chosen item and sends the admin token', async () => {
    localStorage.setItem('admin_token', 'tok');
    renderPage();
    await screen.findByText('S');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة حجم' }));
    const drawer = screen.getByRole('dialog', { name: 'إضافة حجم جديد' });
    fireEvent.change(within(drawer).getByLabelText('المنتج'), { target: { value: 'i2' } });
    fireEvent.change(within(drawer).getByLabelText('اسم الحجم'), { target: { value: ' XL ' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'إضافة الحجم' }));

    await waitFor(() => expect(callsWith('POST')).toHaveLength(1));
    const [url, options] = callsWith('POST')[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/sizes$/);
    expect(JSON.parse(options.body)).toEqual({ title: 'XL', itemId: 'i2' });
    expect(options.headers['x-admin-token']).toBe('tok');
    expect(await screen.findByText('تمت إضافة الحجم')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks for a size name before sending', async () => {
    renderPage();
    await screen.findByText('S');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة حجم' }));
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الحجم' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('يرجى إدخال اسم الحجم');
    expect(callsWith('POST')).toHaveLength(0);
  });

  it('rejects a sort order that is not a whole number', async () => {
    renderPage();
    await screen.findByText('S');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة حجم' }));
    fireEvent.change(screen.getByLabelText('اسم الحجم'), { target: { value: 'XL' } });
    fireEvent.change(screen.getByLabelText('الترتيب'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الحجم' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('الترتيب يجب أن يكون رقماً صحيحاً');
    expect(callsWith('POST')).toHaveLength(0);
  });

  it('edits a size with PUT and the admin token', async () => {
    localStorage.setItem('admin_token', 'tok');
    renderPage();
    await screen.findByText('S');

    fireEvent.click(screen.getByRole('button', { name: 'تعديل S - Black Tee' }));
    const drawer = screen.getByRole('dialog', { name: 'تعديل الحجم' });
    expect(within(drawer).getByLabelText('المنتج').disabled).toBe(true);
    fireEvent.change(within(drawer).getByLabelText('اسم الحجم'), { target: { value: 'Small' } });
    fireEvent.change(within(drawer).getByLabelText('الترتيب'), { target: { value: '4' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'حفظ التعديل' }));

    await waitFor(() => expect(callsWith('PUT')).toHaveLength(1));
    const [url, options] = callsWith('PUT')[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/sizes\/s1$/);
    expect(JSON.parse(options.body)).toEqual({ title: 'Small', sortOrder: 4 });
    expect(options.headers['x-admin-token']).toBe('tok');
    expect(await screen.findByText('تم حفظ الحجم')).toBeTruthy();
  });

  it('deletes after an inline Yes without window.confirm', async () => {
    renderPage();
    await screen.findByText('S');

    fireEvent.click(screen.getByRole('button', { name: 'حذف S - Black Tee' }));
    const confirm = screen.getByRole('group', { name: 'تأكيد حذف S - Black Tee' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'نعم' }));

    await waitFor(() => expect(screen.queryByText('S')).toBeNull());
    expect(callsWith('DELETE')).toHaveLength(1);
    expect(String(callsWith('DELETE')[0][0])).toMatch(/\/api\/admin\/store\/sizes\/s1$/);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('تم حذف الحجم')).toBeTruthy();
  });

  it('cancels the delete without calling the API', async () => {
    renderPage();
    await screen.findByText('S');
    fireEvent.click(screen.getByRole('button', { name: 'حذف S - Black Tee' }));
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(screen.getByText('S')).toBeTruthy();
    expect(callsWith('DELETE')).toHaveLength(0);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('filters the table by item or size', async () => {
    sizes.push({ id: 's3', itemId: 'i2', itemTitle: 'Blue Hoodie', title: 'XL', sortOrder: 0 });
    renderPage();
    await screen.findByText('XL');
    fireEvent.change(screen.getByLabelText('بحث في الأحجام'), { target: { value: 'hoodie' } });
    expect(screen.getByText('XL')).toBeTruthy();
    expect(screen.queryByText('M')).toBeNull();
  });

  it('explains a rejected token', async () => {
    failWith = { status: 401, body: { error: 'Unauthorized' } };
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('رمز الأدمن غير صحيح أو مفقود');
  });

  it('explains a duplicate size from the server', async () => {
    renderPage();
    await screen.findByText('S');
    failWith = { status: 409, body: { error: 'CONFLICT', message: 'Size already exists for this item' } };
    fireEvent.click(screen.getByRole('button', { name: 'إضافة حجم' }));
    fireEvent.change(screen.getByLabelText('اسم الحجم'), { target: { value: 'M' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الحجم' }));
    expect(await screen.findByText('هذا الحجم موجود مسبقاً لهذا المنتج')).toBeTruthy();
  });
});
