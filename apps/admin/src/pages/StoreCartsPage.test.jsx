import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreCartsPage, { summarizeCarts, titleOf } from './StoreCartsPage';
import { ToastProvider } from '../design/feedback';

let lines;
let failWith;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (failWith) return { ok: false, status: failWith.status, json: async () => failWith.body };
    if (method === 'GET' && String(url).endsWith('/api/admin/store/cart')) {
      return { ok: true, status: 200, json: async () => ({ data: lines }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) };
  });
}

function renderPage() {
  return render(
    <ToastProvider>
      <StoreCartsPage />
    </ToastProvider>
  );
}

describe('StoreCartsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    failWith = null;
    lines = [
      { id: 'c1', deviceId: 'device-abc', itemId: 'i1', itemTitle: 'Black Tee', size: 'M', quantity: 2, createdAt: '2025-01-02T10:00:00.000Z' },
      { id: 'c2', deviceId: 'device-xyz', itemId: 'i2', itemTitle: 'Blue Polo', size: 'L', quantity: 1, createdAt: '2025-01-03T10:00:00.000Z' },
      { id: 'c3', deviceId: 'device-abc', itemId: 'i2', itemTitle: 'Blue Polo', size: 'S', quantity: 3, createdAt: '2025-01-04T10:00:00.000Z' }
    ];
    installFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reads the title of a line, falling back to the item id', () => {
    expect(titleOf({ itemTitle: 'Tee', itemId: 'i1' })).toBe('Tee');
    expect(titleOf({ itemId: 'i9' })).toBe('i9');
    expect(titleOf({})).toBe('-');
  });

  it('summarises lines, pieces and devices', () => {
    expect(summarizeCarts(lines)).toEqual({ lines: 3, pieces: 6, devices: 2 });
    expect(summarizeCarts([])).toEqual({ lines: 0, pieces: 0, devices: 0 });
  });

  it('lists the cart lines of every device with summary cards', async () => {
    renderPage();
    expect(await screen.findAllByText('device-abc')).toHaveLength(2);
    expect(screen.getByText('Black Tee')).toBeTruthy();
    expect(screen.getByLabelText('عناصر السلات: 3')).toBeTruthy();
    expect(screen.getByLabelText('إجمالي القطع: 6')).toBeTruthy();
    expect(screen.getByLabelText('الأجهزة: 2')).toBeTruthy();
  });

  it('sends the stored admin token as x-admin-token', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    lines = [];
    renderPage();
    expect(await screen.findByText('لا توجد سلات بعد')).toBeTruthy();
    const [url, options] = globalThis.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/cart$/);
    expect(options.headers['x-admin-token']).toBe('secret-token');
  });

  it('searches by device, product or size', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.change(screen.getByLabelText('بحث في السلات'), { target: { value: 'polo' } });
    expect(screen.queryByText('Black Tee')).toBeNull();
    expect(screen.getAllByText('Blue Polo').length).toBe(2);
  });

  it('asks before deleting a line, then removes it', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Black Tee - device-abc' }));
    const group = screen.getByRole('group', { name: 'تأكيد حذف Black Tee' });
    fireEvent.click(within(group).getByRole('button', { name: 'نعم' }));

    expect(await screen.findByText('تم حذف العنصر من السلة')).toBeTruthy();
    expect(screen.queryByText('Black Tee')).toBeNull();
    const [url, options] = globalThis.fetch.mock.calls.at(-1);
    expect(String(url)).toMatch(/\/api\/admin\/store\/cart\/c1$/);
    expect(options.method).toBe('DELETE');
  });

  it('cancelling the confirmation keeps the line', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Black Tee - device-abc' }));
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(screen.getByText('Black Tee')).toBeTruthy();
    expect(globalThis.fetch.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('shows an error when the token is rejected', async () => {
    failWith = { status: 401, body: { error: 'Unauthorized' } };
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('رمز الأدمن');
    expect(screen.getByText('تعذر عرض السلات')).toBeTruthy();
  });
});
