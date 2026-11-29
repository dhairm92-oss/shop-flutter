import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreOrdersPage, { formatMoney, itemsText, methodLabel, summarizeOrders } from './StoreOrdersPage';

let orders;
let failWith;
let patchFails;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, options) => {
    if (options?.method === 'PATCH') {
      if (patchFails) return { ok: false, status: 500, json: async () => ({ error: 'boom' }) };
      return { ok: true, status: 200, json: async () => ({ data: { status: JSON.parse(options.body).status } }) };
    }
    if (failWith) return { ok: false, status: failWith.status, json: async () => failWith.body };
    if (String(url).endsWith('/api/admin/store/orders')) {
      return { ok: true, status: 200, json: async () => ({ data: orders }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) };
  });
}

describe('StoreOrdersPage', () => {
  beforeEach(() => {
    localStorage.clear();
    failWith = null;
    patchFails = false;
    orders = [
      {
        id: 'order-1111-aaaa',
        deviceId: 'device-abc',
        paymentMethod: 'cash',
        status: 'PLACED',
        total: 3760,
        createdAt: '2025-01-02T10:00:00.000Z',
        items: [
          { title: 'Black Tee', size: 'M', quantity: 2 },
          { title: 'Blue Polo', size: 'L', quantity: 1 }
        ]
      },
      {
        id: 'order-2222-bbbb',
        deviceId: 'device-xyz',
        paymentMethod: 'card',
        status: 'PLACED',
        total: 1180,
        createdAt: '2025-01-03T10:00:00.000Z',
        items: [{ title: 'Grey Hoodie', size: '', quantity: 1 }]
      }
    ];
    installFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('formats money, payment methods and the items of an order', () => {
    expect(formatMoney(3760)).toBe('$ 3,760');
    expect(formatMoney('x')).toBe('-');
    expect(methodLabel('cash')).toBe('نقداً');
    expect(methodLabel('other')).toBe('other');
    expect(itemsText(orders[0])).toBe('Black Tee (M) x2، Blue Polo (L) x1');
    expect(itemsText(orders[1])).toBe('Grey Hoodie x1');
    expect(itemsText({})).toBe('-');
  });

  it('summarises orders, sales and devices', () => {
    expect(summarizeOrders(orders)).toEqual({ orders: 2, revenue: 4940, devices: 2 });
    expect(summarizeOrders([])).toEqual({ orders: 0, revenue: 0, devices: 0 });
  });

  it('lists the orders with summary cards', async () => {
    render(<StoreOrdersPage />);
    expect(await screen.findByText('device-abc')).toBeTruthy();
    expect(screen.getByText('order-11')).toBeTruthy();
    expect(screen.getByText('Black Tee (M) x2، Blue Polo (L) x1')).toBeTruthy();
    expect(screen.getByText('$ 3,760')).toBeTruthy();
    expect(screen.getByLabelText('عدد الطلبات: 2')).toBeTruthy();
    expect(screen.getByText('$ 4,940')).toBeTruthy();
  });

  it('sends the stored admin token as x-admin-token', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    orders = [];
    render(<StoreOrdersPage />);
    expect(await screen.findByText('لا توجد طلبات بعد')).toBeTruthy();
    const [url, options] = globalThis.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/orders$/);
    expect(options.headers['x-admin-token']).toBe('secret-token');
  });

  it('searches by device, order number or product', async () => {
    render(<StoreOrdersPage />);
    await screen.findByText('device-abc');
    fireEvent.change(screen.getByLabelText('بحث في الطلبات'), { target: { value: 'hoodie' } });
    expect(screen.queryByText('device-abc')).toBeNull();
    expect(screen.getByText('device-xyz')).toBeTruthy();
  });

  it('moves an order along with the status list and sends it to the server', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    render(<StoreOrdersPage />);
    await screen.findByText('device-abc');
    const select = screen.getByLabelText('حالة الطلب order-11');
    expect(select.value).toBe('PLACED');
    fireEvent.change(select, { target: { value: 'IN_TRANSIT' } });
    expect(screen.getByLabelText('حالة الطلب order-11').value).toBe('IN_TRANSIT');
    const patch = globalThis.fetch.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(String(patch[0])).toMatch(/\/api\/admin\/store\/orders\/order-1111-aaaa\/status$/);
    expect(JSON.parse(patch[1].body)).toEqual({ status: 'IN_TRANSIT' });
    expect(patch[1].headers['x-admin-token']).toBe('secret-token');
  });

  it('puts the old status back and says so when the update fails', async () => {
    patchFails = true;
    render(<StoreOrdersPage />);
    await screen.findByText('device-abc');
    fireEvent.change(screen.getByLabelText('حالة الطلب order-11'), { target: { value: 'DELIVERED' } });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('تعذر تحديث حالة الطلب');
    expect(screen.getByLabelText('حالة الطلب order-11').value).toBe('PLACED');
  });

  it('assigns a courier to an order and sends the name and phone to the server', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    render(<StoreOrdersPage />);
    await screen.findByText('device-abc');
    const save = screen.getByLabelText('حفظ المندوب order-11');
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('اسم المندوب order-11'), { target: { value: ' Omar ' } });
    fireEvent.change(screen.getByLabelText('هاتف المندوب order-11'), { target: { value: '+970599123456' } });
    expect(screen.getByLabelText('حفظ المندوب order-11').disabled).toBe(false);
    fireEvent.click(screen.getByLabelText('حفظ المندوب order-11'));
    const patch = globalThis.fetch.mock.calls.find(([url, options]) => options?.method === 'PATCH' && String(url).endsWith('/courier'));
    expect(String(patch[0])).toMatch(/\/api\/admin\/store\/orders\/order-1111-aaaa\/courier$/);
    expect(JSON.parse(patch[1].body)).toEqual({ name: 'Omar', phone: '+970599123456' });
    expect(patch[1].headers['x-admin-token']).toBe('secret-token');
    expect(screen.getByLabelText('اسم المندوب order-11').value).toBe('Omar');
  });

  it('puts the old courier back and says so when saving fails', async () => {
    patchFails = true;
    render(<StoreOrdersPage />);
    await screen.findByText('device-abc');
    fireEvent.change(screen.getByLabelText('اسم المندوب order-11'), { target: { value: 'Omar' } });
    fireEvent.click(screen.getByLabelText('حفظ المندوب order-11'));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('تعذر حفظ بيانات المندوب');
    expect(screen.getByLabelText('اسم المندوب order-11').value).toBe('');
  });

  it('shows an error when the token is rejected', async () => {
    failWith = { status: 401, body: { error: 'Unauthorized' } };
    render(<StoreOrdersPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('رمز الأدمن');
    expect(screen.getByText('تعذر عرض الطلبات')).toBeTruthy();
  });
});
