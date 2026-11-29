import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreAddressesPage, { summarizeAddresses, titleOf } from './StoreAddressesPage';
import { ToastProvider } from '../design/feedback';

let addresses;
let failWith;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    if (failWith) return { ok: false, status: failWith.status, json: async () => failWith.body };
    if (method === 'GET' && String(url).endsWith('/api/admin/store/addresses')) {
      return { ok: true, status: 200, json: async () => ({ data: addresses }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) };
  });
}

function renderPage() {
  return render(
    <ToastProvider>
      <StoreAddressesPage />
    </ToastProvider>
  );
}

describe('StoreAddressesPage', () => {
  beforeEach(() => {
    localStorage.clear();
    failWith = null;
    addresses = [
      { id: 'a1', deviceId: 'device-abc', title: 'Home', fullAddress: '925 S Chugach St', isDefault: true, createdAt: '2025-01-02T10:00:00.000Z' },
      { id: 'a2', deviceId: 'device-abc', title: 'Office', fullAddress: '2438 6th Ave', isDefault: false, createdAt: '2025-01-03T10:00:00.000Z' },
      { id: 'a3', deviceId: 'device-xyz', title: 'Flat', fullAddress: '1 Main St', isDefault: true, createdAt: '2025-01-04T10:00:00.000Z' }
    ];
    installFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reads the title of an address, falling back to a dash', () => {
    expect(titleOf({ title: 'Home' })).toBe('Home');
    expect(titleOf({})).toBe('-');
  });

  it('summarises addresses, devices and defaults', () => {
    expect(summarizeAddresses(addresses)).toEqual({ addresses: 3, devices: 2, defaults: 2 });
    expect(summarizeAddresses([])).toEqual({ addresses: 0, devices: 0, defaults: 0 });
  });

  it('lists the addresses of every device with summary cards', async () => {
    renderPage();
    expect(await screen.findAllByText('device-abc')).toHaveLength(2);
    expect(screen.getByText('925 S Chugach St')).toBeTruthy();
    expect(screen.getAllByText('افتراضي')).toHaveLength(2);
    expect(screen.getByLabelText('إجمالي العناوين: 3')).toBeTruthy();
    expect(screen.getByLabelText('الأجهزة: 2')).toBeTruthy();
    expect(screen.getByLabelText('العناوين الافتراضية: 2')).toBeTruthy();
  });

  it('sends the stored admin token as x-admin-token', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    addresses = [];
    renderPage();
    expect(await screen.findByText('لا توجد عناوين بعد')).toBeTruthy();
    const [url, options] = globalThis.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/addresses$/);
    expect(options.headers['x-admin-token']).toBe('secret-token');
  });

  it('searches by device, name or address', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.change(screen.getByLabelText('بحث في العناوين'), { target: { value: 'main' } });
    expect(screen.queryByText('Home')).toBeNull();
    expect(screen.getByText('Flat')).toBeTruthy();
  });

  it('asks before deleting an address, then removes it', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Office - device-abc' }));
    const group = screen.getByRole('group', { name: 'تأكيد حذف Office' });
    fireEvent.click(within(group).getByRole('button', { name: 'نعم' }));

    expect(await screen.findByText('تم حذف العنوان')).toBeTruthy();
    expect(screen.queryByText('Office')).toBeNull();
    const [url, options] = globalThis.fetch.mock.calls.at(-1);
    expect(String(url)).toMatch(/\/api\/admin\/store\/addresses\/a2$/);
    expect(options.method).toBe('DELETE');
  });

  it('cancelling the confirmation keeps the address', async () => {
    renderPage();
    await screen.findAllByText('device-abc');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Office - device-abc' }));
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(screen.getByText('Office')).toBeTruthy();
    expect(globalThis.fetch.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('shows an error when the token is rejected', async () => {
    failWith = { status: 401, body: { error: 'Unauthorized' } };
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('رمز الأدمن');
    expect(screen.getByText('تعذر عرض العناوين')).toBeTruthy();
  });
});
