import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreCouriersPage from './StoreCouriersPage';

let couriers;
let failWith;

function installFetch() {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const path = String(url);
    if (failWith) return { ok: false, status: failWith.status, json: async () => failWith.body };
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ data: couriers }) };
    if (method === 'POST') {
      const body = JSON.parse(options.body);
      const created = { id: 'c2', name: body.name, phone: body.phone, token: 'tok-2', active: true, ongoing: 0 };
      couriers = [...couriers, created];
      return { ok: true, status: 201, json: async () => ({ data: created }) };
    }
    if (method === 'PATCH') {
      const id = path.split('/').pop();
      couriers = couriers.map((entry) => (entry.id === id ? { ...entry, active: JSON.parse(options.body).active } : entry));
      return { ok: true, status: 200, json: async () => ({ data: {} }) };
    }
    if (method === 'DELETE') {
      const id = path.split('/').pop();
      couriers = couriers.filter((entry) => entry.id !== id);
      return { ok: true, status: 200, json: async () => ({ data: {} }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) };
  });
}

function callsWith(method) {
  return globalThis.fetch.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === method);
}

describe('StoreCouriersPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('store_admin_token', 'secret-token');
    failWith = null;
    couriers = [{ id: 'c1', name: 'Ali', phone: '0599000001', token: 'tok-1', active: true, ongoing: 2 }];
    installFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists the couriers with their personal link and load', async () => {
    render(<StoreCouriersPage />);
    expect(await screen.findByText('Ali')).toBeTruthy();
    expect(screen.getByText('طلبات حالية: 2')).toBeTruthy();
    expect(screen.getByLabelText('رابط Ali').value).toMatch(/\/api\/courier\?t=tok-1$/);
    const [url, options] = globalThis.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/couriers$/);
    expect(options.headers['x-admin-token']).toBe('secret-token');
  });

  it('shows a friendly empty state', async () => {
    couriers = [];
    render(<StoreCouriersPage />);
    expect(await screen.findByText('لا يوجد مناديب بعد')).toBeTruthy();
  });

  it('adds a courier and shows them in the list', async () => {
    render(<StoreCouriersPage />);
    await screen.findByText('Ali');
    fireEvent.change(screen.getByLabelText('اسم المندوب'), { target: { value: ' Omar ' } });
    fireEvent.change(screen.getByLabelText('هاتف المندوب'), { target: { value: '0599000002' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة مندوب' }));
    expect(await screen.findByText('Omar')).toBeTruthy();
    expect(JSON.parse(callsWith('POST')[0][1].body)).toEqual({ name: 'Omar', phone: '0599000002' });
  });

  it('asks for a name before adding', async () => {
    render(<StoreCouriersPage />);
    await screen.findByText('Ali');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة مندوب' }));
    expect((await screen.findByRole('alert')).textContent).toContain('يرجى إدخال اسم المندوب');
    expect(callsWith('POST')).toHaveLength(0);
  });

  it('pauses a courier', async () => {
    render(<StoreCouriersPage />);
    await screen.findByText('Ali');
    fireEvent.click(screen.getByRole('button', { name: 'إيقاف Ali' }));
    expect(await screen.findByRole('button', { name: 'تشغيل Ali' })).toBeTruthy();
    expect(JSON.parse(callsWith('PATCH')[0][1].body)).toEqual({ active: false });
  });

  it('needs a second tap to delete a courier', async () => {
    render(<StoreCouriersPage />);
    await screen.findByText('Ali');
    fireEvent.click(screen.getByRole('button', { name: 'حذف Ali' }));
    expect(callsWith('DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد حذف Ali' }));
    await waitFor(() => expect(callsWith('DELETE')).toHaveLength(1));
    expect(await screen.findByText('لا يوجد مناديب بعد')).toBeTruthy();
  });

  it('says so when the token is wrong', async () => {
    failWith = { status: 401, body: { error: 'Unauthorized' } };
    render(<StoreCouriersPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('رمز الأدمن');
  });
});
