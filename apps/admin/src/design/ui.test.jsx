import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Package } from 'lucide-react';
import { Avatar, Badge, Button, Drawer, EmptyState, GlassCard, SkeletonBlock, StatusBadge, initialsOf } from './ui';
import { DataTable, FilterChips, Pagination, SearchInput, paginate, pageCount, usePagination } from './dataTable';
import { CountUp, TiltCard, tiltFor } from './motion';
import { ToastProvider, useToast } from './feedback';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ui primitives', () => {
  it('draws a glass card, buttons with icons and badges', () => {
    render(
      <GlassCard data-testid="card">
        <Button icon={Package}>حفظ</Button>
        <Badge tone="success">متوفر</Badge>
        <StatusBadge status="DELIVERED" />
      </GlassCard>
    );
    expect(screen.getByTestId('card').className).toContain('glass-panel');
    expect(screen.getByTestId('card').className).toContain('rounded-2xl');
    expect(screen.getByRole('button', { name: 'حفظ' })).toBeInTheDocument();
    expect(screen.getByText('متوفر')).toBeInTheDocument();
    expect(screen.getByText('تم التسليم')).toHaveAttribute('data-status', 'DELIVERED');
  });

  it('builds avatar initials from a name or an e-mail', () => {
    expect(initialsOf('Sara Khaled')).toBe('SK');
    expect(initialsOf('admin@fashionstore.com')).toBe('AD');
    expect(initialsOf('')).toBe('؟');
    render(<Avatar name="admin@fashionstore.com" label="حساب المشرف" />);
    expect(screen.getByRole('img', { name: 'حساب المشرف' })).toHaveTextContent('AD');
  });

  it('shows a skeleton status while loading and an empty state', () => {
    render(
      <>
        <SkeletonBlock lines={3} label="جارٍ تحميل الطلبات" />
        <EmptyState title="لا توجد طلبات" hint="ستظهر هنا الطلبات الجديدة" />
      </>
    );
    expect(screen.getByRole('status', { name: 'جارٍ تحميل الطلبات' })).toBeInTheDocument();
    expect(screen.getByText('لا توجد طلبات')).toBeInTheDocument();
  });
});

describe('Drawer', () => {
  function DrawerHarness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          فتح
        </button>
        <Drawer open={open} title="منتج جديد" onClose={() => setOpen(false)}>
          <label htmlFor="name">الاسم</label>
          <input id="name" />
          <button type="button">حفظ</button>
        </Drawer>
      </>
    );
  }

  it('opens as a labelled dialog, focuses the first field and closes on Escape', () => {
    render(<DrawerHarness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'فتح' }));
    const dialog = screen.getByRole('dialog', { name: 'منتج جديد' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.activeElement).toBe(screen.getByLabelText('الاسم'));

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps Tab inside and closes from the close button and the backdrop', () => {
    render(<DrawerHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'فتح' }));
    const save = screen.getByRole('button', { name: 'حفظ' });
    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'إغلاق النافذة' }));

    fireEvent.click(screen.getByRole('button', { name: 'إغلاق النافذة' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'فتح' }));
    fireEvent.click(screen.getByTestId('drawer-backdrop'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('tables, filters and pagination', () => {
  const columns = [
    { key: 'name', header: 'الاسم' },
    { key: 'qty', header: 'الكمية', render: (row) => `${row.qty} قطعة` }
  ];

  it('paginates with clamped pages', () => {
    const rows = Array.from({ length: 23 }, (_, index) => index + 1);
    expect(pageCount(23, 10)).toBe(3);
    expect(pageCount(0, 10)).toBe(1);
    expect(paginate(rows, 3, 10).rows).toEqual([21, 22, 23]);
    expect(paginate(rows, 9, 10).page).toBe(3);
    expect(paginate(rows, 0, 10).rows[0]).toBe(1);
  });

  it('renders a sticky header, rows, skeletons and the empty state', () => {
    const { rerender } = render(<DataTable columns={columns} rows={[]} loading caption="جدول" />);
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
    expect(document.querySelector('thead').className).toContain('sticky');
    expect(screen.getByRole('status')).toHaveTextContent('جارٍ التحميل...');

    rerender(<DataTable columns={columns} rows={[{ id: 'a', name: 'قميص', qty: 3 }]} caption="جدول" />);
    expect(screen.getByText('قميص')).toBeInTheDocument();
    expect(screen.getByText('3 قطعة')).toBeInTheDocument();

    rerender(<DataTable columns={columns} rows={[]} emptyTitle="لا توجد منتجات" caption="جدول" />);
    expect(screen.getByText('لا توجد منتجات')).toBeInTheDocument();
  });

  it('moves between pages and goes back to page 1 when filters change', () => {
    function Harness() {
      const [query, setQuery] = useState('');
      const all = Array.from({ length: 25 }, (_, index) => ({ id: String(index), name: `منتج ${index + 1}`, qty: index }));
      const rows = all.filter((row) => row.name.includes(query));
      const paging = usePagination(rows, { pageSize: 10, resetKey: query });
      return (
        <>
          <SearchInput label="بحث" value={query} onChange={setQuery} />
          <DataTable columns={columns} rows={paging.rows} caption="جدول" />
          <Pagination page={paging.page} pages={paging.pages} total={paging.total} onChange={paging.setPage} />
        </>
      );
    }
    render(<Harness />);
    expect(screen.getByText('صفحة 1 من 3 — 25 سجل')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'الصفحة السابقة' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'الصفحة التالية' }));
    expect(screen.getByText('منتج 11')).toBeInTheDocument();
    expect(screen.queryByText('منتج 1')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('بحث'), { target: { value: 'منتج 2' } });
    expect(screen.getByText('منتج 2')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('marks the pressed filter chip', () => {
    const onChange = vi.fn();
    render(
      <FilterChips
        label="فلتر"
        value="ALL"
        onChange={onChange}
        options={[
          { value: 'ALL', label: 'الكل' },
          { value: 'ADMIN', label: 'المشرفون' }
        ]}
      />
    );
    expect(screen.getByRole('button', { name: 'الكل' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'المشرفون' }));
    expect(onChange).toHaveBeenCalledWith('ADMIN');
  });
});

describe('motion', () => {
  it('tilts toward the pointer and settles back on leave', () => {
    expect(tiltFor({ left: 0, top: 0, width: 100, height: 100 }, 50, 50)).toEqual({ rotateX: 0, rotateY: 0 });
    expect(tiltFor({ left: 0, top: 0, width: 100, height: 100 }, 100, 0)).toEqual({ rotateX: 6, rotateY: 6 });
    expect(tiltFor({ left: 0, top: 0, width: 0, height: 0 }, 1, 1)).toEqual({ rotateX: 0, rotateY: 0 });

    render(
      <TiltCard data-testid="tilt">
        <span>بطاقة</span>
      </TiltCard>
    );
    const card = screen.getByTestId('tilt');
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 100 });
    fireEvent.mouseMove(card, { clientX: 0, clientY: 100 });
    expect(Number(card.dataset.tiltY)).toBeLessThan(0);
    expect(Number(card.dataset.tiltX)).toBeLessThan(0);
    fireEvent.mouseLeave(card);
    expect(card.dataset.tiltX).toBe('0');
    expect(card.dataset.tiltY).toBe('0');
  });

  it('counts up to the final value and always exposes it to screen readers', async () => {
    render(<CountUp value={1250} duration={50} format={(n) => Math.round(n).toLocaleString('en')} />);
    expect(screen.getByLabelText('1,250')).toBeInTheDocument();
    await screen.findByText('1,250');
  });

  it('shows the final number at once when motion is reduced', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    }));
    render(<CountUp value={42} />);
    expect(screen.getByText('42')).toBeInTheDocument();
  });
});

describe('toasts', () => {
  function ToastHarness() {
    const toast = useToast();
    return (
      <button type="button" onClick={() => toast.success('تم حفظ المنتج')}>
        احفظ
      </button>
    );
  }

  it('shows a dismissible toast that also closes by itself', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider duration={1000}>
        <ToastHarness />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'احفظ' }));
    expect(screen.getByRole('status', { name: 'الإشعارات' })).toHaveTextContent('تم حفظ المنتج');
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الإشعار' }));
    expect(screen.queryByText('تم حفظ المنتج')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'احفظ' }));
    expect(screen.getByText('تم حفظ المنتج')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByText('تم حفظ المنتج')).not.toBeInTheDocument();
  });

  it('does nothing outside a provider instead of crashing', () => {
    render(<ToastHarness />);
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'احفظ' }))).not.toThrow();
  });
});
