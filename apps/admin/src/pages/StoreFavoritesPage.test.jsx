import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoreFavoritesPage, { sloganOf, summarizeFavorites } from './StoreFavoritesPage';

function mockFetch(status, body) {
  globalThis.fetch = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  }));
}

const FAVORITES = [
  {
    id: 'f1',
    deviceId: 'device-abc',
    itemId: 'i1',
    createdAt: '2025-01-02T10:00:00.000Z',
    item: { regularFitSlogan: 'Regular fit slogan' }
  },
  {
    id: 'f2',
    deviceId: 'device-xyz',
    itemId: 'i1',
    createdAt: '2025-01-03T10:00:00.000Z',
    item: { regularFitSlogan: 'Regular fit slogan' }
  },
  { id: 'f3', deviceId: 'device-abc', itemId: 'i2', createdAt: '2025-01-04T10:00:00.000Z', regularFitSlogan: 'Polo' }
];

describe('StoreFavoritesPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reads the slogan from the nested item, the favourite itself or the item id', () => {
    expect(sloganOf({ item: { regularFitSlogan: 'Nested' }, itemId: 'i1' })).toBe('Nested');
    expect(sloganOf({ regularFitSlogan: 'Flat', itemId: 'i1' })).toBe('Flat');
    expect(sloganOf({ itemId: 'i9' })).toBe('i9');
    expect(sloganOf({})).toBe('-');
  });

  it('summarises favourites, devices and the most-loved item', () => {
    expect(summarizeFavorites(FAVORITES)).toEqual({
      total: 3,
      devices: 2,
      top: { name: 'Regular fit slogan', count: 2 }
    });
    expect(summarizeFavorites([])).toEqual({ total: 0, devices: 0, top: null });
  });

  it('lists the favourites made by devices with summary cards', async () => {
    mockFetch(200, { favorites: FAVORITES });
    render(<StoreFavoritesPage />);

    expect(await screen.findAllByText('device-abc')).toHaveLength(2);
    expect(screen.getAllByText('Regular fit slogan').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText('إجمالي المفضلات: 3')).toBeTruthy();
    expect(screen.getByLabelText('الأجهزة: 2')).toBeTruthy();
    expect(document.querySelector('thead').className).toContain('sticky');
  });

  it('searches by device or item', async () => {
    mockFetch(200, { favorites: FAVORITES });
    render(<StoreFavoritesPage />);
    await screen.findAllByText('device-abc');
    fireEvent.change(screen.getByLabelText('بحث في المفضلات'), { target: { value: 'polo' } });
    expect(screen.getByText('device-abc')).toBeTruthy();
    expect(screen.queryByText('device-xyz')).toBeNull();
  });

  it('sends the stored admin token as x-admin-token', async () => {
    localStorage.setItem('store_admin_token', 'secret-token');
    mockFetch(200, { favorites: [] });
    render(<StoreFavoritesPage />);

    expect(await screen.findByText('لا توجد مفضلات بعد')).toBeTruthy();
    const [url, options] = globalThis.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/admin\/store\/favorites$/);
    expect(options.headers['x-admin-token']).toBe('secret-token');
    expect(screen.getByText('الرمز محفوظ')).toBeTruthy();
  });

  it('reloads with a new token typed in the access card', async () => {
    mockFetch(200, { favorites: [] });
    render(<StoreFavoritesPage />);
    await screen.findByText('لا توجد مفضلات بعد');
    fireEvent.change(screen.getByLabelText('رمز الأدمن'), { target: { value: 'new-token' } });
    expect(localStorage.getItem('admin_token')).toBe('new-token');
    await screen.findByText('لا توجد مفضلات بعد');
    const [, options] = globalThis.fetch.mock.calls.at(-1);
    expect(options.headers['x-admin-token']).toBe('new-token');
  });

  it('shows an error when the token is rejected', async () => {
    mockFetch(401, { message: 'unauthorized' });
    render(<StoreFavoritesPage />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('رمز الأدمن');
    expect(screen.getByText('تعذر عرض المفضلات')).toBeTruthy();
  });
});
