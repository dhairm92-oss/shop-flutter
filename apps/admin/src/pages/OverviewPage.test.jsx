import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import OverviewPage, { firstImage, productImages, todayLabel } from './OverviewPage';
import { ThemeProvider } from '../core/themeContext';

const today = new Date().toISOString();

function makeApi({ products = [], orders = [], users = [], fail = null, pending = false } = {}) {
  const calls = [];
  const list = vi.fn(async (path) => {
    calls.push(path);
    if (pending) return new Promise(() => {});
    if (fail) throw fail;
    if (path === '/api/products') return products;
    if (path === '/api/admin/orders') return orders;
    if (path === '/api/admin/users') return users;
    return [];
  });
  return { api: { list, call: vi.fn() }, calls };
}

function renderPage(api, onNavigate = vi.fn()) {
  render(
    <ThemeProvider>
      <OverviewPage api={api} onNavigate={onNavigate} />
    </ThemeProvider>
  );
  return onNavigate;
}

const sample = {
  products: [
    { id: 'p1', titleAr: 'قميص أبيض', titleEn: 'White Shirt', stock: 2, images: ['/images/shirt.png'] },
    { id: 'p2', titleAr: 'جاكيت جلد', titleEn: 'Leather Jacket', stock: 0, images: [] },
    { id: 'p3', titleAr: 'بنطال', titleEn: 'Trousers', stock: 40, images: [] }
  ],
  orders: [
    { id: 'ord-1', status: 'DELIVERED', totalAmount: 200, createdAt: today, user: { name: 'أحمد' } },
    { id: 'ord-2', status: 'PENDING', totalAmount: 50.5, createdAt: today, user: { name: 'سارة' } },
    { id: 'ord-3', status: 'CANCELLED', totalAmount: 999, createdAt: today, user: { name: 'ليلى' } }
  ],
  users: [{ id: 'u1' }, { id: 'u2' }]
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OverviewPage', () => {
  it('derives everything from the existing products, orders and users endpoints', async () => {
    const { api, calls } = makeApi(sample);
    renderPage(api);
    expect(await screen.findByLabelText('المنتجات: 3')).toBeInTheDocument();
    expect(calls.sort()).toEqual(['/api/admin/orders', '/api/admin/users', '/api/products']);
    expect(screen.getByLabelText('الطلبات: 3')).toBeInTheDocument();
    expect(screen.getByLabelText('المستخدمون: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('الإيرادات: 250.50 ر.س')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-kpi]')).toHaveLength(4);
  });

  it('shows the date context next to the page title', async () => {
    const { api } = makeApi(sample);
    renderPage(api);
    await screen.findByLabelText('المنتجات: 3');
    expect(screen.getByRole('heading', { name: 'نظرة عامة' })).toBeInTheDocument();
    expect(screen.getByText(todayLabel(), { exact: false })).toBeInTheDocument();
  });

  it('formats the date label for the given day', () => {
    const label = todayLabel(new Date(2026, 10, 1));
    expect(typeof label).toBe('string');
    expect(label.length).toBeGreaterThan(0);
    expect(label).toBe(
      new Date(2026, 10, 1).toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    );
  });

  it('draws the sales and orders-by-status charts', async () => {
    const { api } = makeApi(sample);
    renderPage(api);
    await screen.findByLabelText('المنتجات: 3');
    const sales = screen.getByRole('region', { name: 'شارت المبيعات' });
    const statuses = screen.getByRole('region', { name: 'شارت حالات الطلبات' });
    // jsdom has no layout, so recharts mounts its responsive container without drawing
    expect(sales.querySelector('.recharts-responsive-container')).not.toBeNull();
    expect(statuses.querySelector('.recharts-responsive-container')).not.toBeNull();
  });

  it('lists the latest orders and opens the orders page from a row', async () => {
    const { api } = makeApi(sample);
    const onNavigate = renderPage(api);
    const recent = await screen.findByRole('region', { name: 'أحدث الطلبات' });
    expect(within(recent).getByText('أحمد')).toBeInTheDocument();
    expect(within(recent).getByText('تم التسليم')).toBeInTheDocument();
    fireEvent.click(within(recent).getByRole('button', { name: 'عرض الطلب ord-2' }));
    expect(onNavigate).toHaveBeenCalledWith('orders');
  });

  it('lists low-stock products lowest first and opens the product for editing', async () => {
    const { api } = makeApi(sample);
    const onNavigate = renderPage(api);
    const low = await screen.findByRole('region', { name: 'منتجات قليلة المخزون' });
    const items = within(low).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('جاكيت جلد');
    expect(items[0]).toHaveTextContent('نفد');
    expect(items[1]).toHaveTextContent('2 قطعة');
    expect(within(low).getByAltText('White Shirt').getAttribute('src')).toBe('http://localhost:4000/images/shirt.png');
    expect(within(low).queryByText('بنطال')).not.toBeInTheDocument();
    fireEvent.click(within(low).getByRole('button', { name: 'تعديل المخزون قميص أبيض' }));
    expect(onNavigate).toHaveBeenCalledWith('products', { query: 'قميص أبيض' });
  });

  it('shows skeletons for every data area while loading', () => {
    const { api } = makeApi({ pending: true });
    renderPage(api);
    expect(screen.getByRole('status', { name: 'جارٍ تحميل المبيعات' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'جارٍ تحميل حالات الطلبات' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'جارٍ تحميل أحدث الطلبات' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'جارٍ تحميل المخزون' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-kpi]')).toHaveLength(0);
  });

  it('shows empty states when there is no data yet', async () => {
    const { api } = makeApi();
    renderPage(api);
    expect(await screen.findByText('لا توجد مبيعات بعد')).toBeInTheDocument();
    expect(screen.getAllByText('لا توجد طلبات بعد')).toHaveLength(2);
    expect(screen.getByText('المخزون بحالة جيدة')).toBeInTheDocument();
    expect(screen.getByLabelText('الإيرادات: 0.00 ر.س')).toBeInTheDocument();
  });

  it('shows one error when the data cannot be loaded', async () => {
    const { api } = makeApi({ fail: Object.assign(new Error('SERVER_ERROR'), { status: 503 }) });
    renderPage(api);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('حدث خطأ في الخادم');
  });
});

describe('OverviewPage low-stock pictures', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('reads product images from an array, JSON text or a single path', () => {
    expect(productImages({ images: ['/images/a.png'] })).toEqual(['/images/a.png']);
    expect(productImages({ images: '["/images/b.png"]' })).toEqual(['/images/b.png']);
    expect(productImages({ images: '/images/c.png' })).toEqual(['/images/c.png']);
    expect(productImages({ images: '[]', imageUrl: '/images/d.png' })).toEqual(['/images/d.png']);
    expect(productImages({ images: [] })).toEqual([]);
    expect(firstImage({ images: '["/images/b.png"]' })).toBe('http://localhost:4000/images/b.png');
  });

  it('shows the real picture, a package icon when there is none, and the icon if the picture fails', async () => {
    const { api } = makeApi({
      products: [
        { id: 'a', titleAr: 'قميص', titleEn: 'Shirt', stock: 1, images: '["/images/shirt.png"]' },
        { id: 'b', titleAr: 'حذاء', titleEn: 'Shoe', stock: 2, images: [] }
      ]
    });
    renderPage(api);
    const low = await screen.findByRole('region', { name: 'منتجات قليلة المخزون' });
    const picture = within(low).getByAltText('Shirt');
    expect(picture.getAttribute('src')).toBe('http://localhost:4000/images/shirt.png');
    const placeholder = within(low).getByRole('img', { name: 'لا توجد صورة لـ حذاء' });
    expect(placeholder.querySelector('svg')).not.toBeNull();

    fireEvent.error(picture);
    expect(within(low).queryByAltText('Shirt')).not.toBeInTheDocument();
    expect(within(low).getByRole('img', { name: 'لا توجد صورة لـ قميص' })).toBeInTheDocument();
  });
});
