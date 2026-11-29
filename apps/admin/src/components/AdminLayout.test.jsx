import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Package, ShoppingCart } from 'lucide-react';
import AdminLayout, { SIDEBAR_STORAGE_KEY, TABLET_QUERY } from './AdminLayout';
import { ThemeProvider } from '../core/themeContext';

const ITEMS = [
  { id: 'products', label: 'المنتجات', icon: Package },
  { id: 'orders', label: 'الطلبات', icon: ShoppingCart }
];

function Shell({ onLogout = () => {}, onSearch = () => {} }) {
  const [active, setActive] = useState('products');
  return (
    <ThemeProvider>
      <AdminLayout
        navItems={ITEMS}
        activeId={active}
        onNavigate={setActive}
        user={{ name: 'Sara Khaled', email: 'sara@example.com' }}
        onLogout={onLogout}
        onSearch={onSearch}
      >
        <p>محتوى {active}</p>
      </AdminLayout>
    </ThemeProvider>
  );
}

function mockMedia(matcher) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: matcher(query),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  }));
}

describe('AdminLayout shell', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('marks the active route and moves the indicator when another route is chosen', () => {
    render(<Shell />);
    const nav = screen.getByRole('navigation', { name: 'أقسام لوحة التحكم' });
    const products = within(nav).getByRole('button', { name: 'المنتجات' });
    const orders = within(nav).getByRole('button', { name: 'الطلبات' });
    expect(products).toHaveAttribute('aria-current', 'page');
    expect(products.querySelector('[data-active-indicator="true"]')).not.toBeNull();
    expect(orders).not.toHaveAttribute('aria-current');

    fireEvent.click(orders);
    expect(orders).toHaveAttribute('aria-current', 'page');
    expect(orders.querySelector('[data-active-indicator="true"]')).not.toBeNull();
    expect(products).not.toHaveAttribute('aria-current');
    expect(screen.getByText('محتوى orders')).toBeInTheDocument();
  });

  it('collapses to an icon rail, keeps routes reachable and remembers the choice', () => {
    render(<Shell />);
    const sidebar = screen.getByRole('complementary', { name: 'القائمة الجانبية' });
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'طي القائمة' }));
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByRole('button', { name: 'توسيع القائمة' })).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');
    const orders = screen.getByRole('button', { name: 'الطلبات' });
    expect(orders).toHaveAttribute('title', 'الطلبات');
    fireEvent.click(orders);
    expect(screen.getByText('محتوى orders')).toBeInTheDocument();

    cleanup();
    render(<Shell />);
    expect(screen.getByRole('complementary', { name: 'القائمة الجانبية' })).toHaveAttribute('data-collapsed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'توسيع القائمة' }));
    expect(screen.getByRole('complementary', { name: 'القائمة الجانبية' })).toHaveAttribute('data-collapsed', 'false');
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false');
  });

  it('starts as an icon rail on tablet widths and can be expanded', () => {
    mockMedia((query) => query === TABLET_QUERY);
    render(<Shell />);
    const sidebar = screen.getByRole('complementary', { name: 'القائمة الجانبية' });
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'توسيع القائمة' }));
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
  });

  it('prefers the saved choice over the tablet default', () => {
    mockMedia((query) => query === TABLET_QUERY);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'false');
    render(<Shell />);
    expect(screen.getByRole('complementary', { name: 'القائمة الجانبية' })).toHaveAttribute(
      'data-collapsed',
      'false'
    );
  });

  it('toggles the theme from the top bar', () => {
    render(<Shell />);
    const toggle = screen.getByRole('button', { name: 'تبديل المظهر' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('admin_theme')).toBe('dark');
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('starts dark when the system prefers dark and nothing is saved', () => {
    mockMedia((query) => query.includes('dark'));
    render(<Shell />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('shows the admin avatar, logs out and submits the top search', () => {
    const onLogout = vi.fn();
    const onSearch = vi.fn();
    render(<Shell onLogout={onLogout} onSearch={onSearch} />);
    expect(screen.getByRole('img', { name: 'حساب المشرف' })).toHaveTextContent('SK');

    fireEvent.change(screen.getByLabelText('بحث في لوحة التحكم'), { target: { value: '  فستان  ' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onSearch).toHaveBeenCalledWith('فستان');

    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('draws the signed-out frame with only the theme toggle when no routes are given', () => {
    render(
      <ThemeProvider>
        <AdminLayout>
          <p>نموذج الدخول</p>
        </AdminLayout>
      </ThemeProvider>
    );
    expect(screen.getByText('نموذج الدخول')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تبديل المظهر' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
