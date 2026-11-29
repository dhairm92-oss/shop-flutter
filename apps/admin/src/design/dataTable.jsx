import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { EmptyState, FIELD_CLASS, Skeleton, cx } from './ui';
import { MotionItem } from './motion';

export const DEFAULT_PAGE_SIZE = 10;

/** Number of pages for `total` rows (always at least 1). */
export function pageCount(total, pageSize = DEFAULT_PAGE_SIZE) {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, pageSize)));
}

/** The rows of page `page` (1-based); out-of-range pages are clamped. */
export function paginate(rows, page, pageSize = DEFAULT_PAGE_SIZE) {
  const list = Array.isArray(rows) ? rows : [];
  const last = pageCount(list.length, pageSize);
  const current = Math.min(Math.max(1, page), last);
  const start = (current - 1) * pageSize;
  return { page: current, pages: last, rows: list.slice(start, start + pageSize) };
}

/** Pagination state that jumps back to page 1 whenever `resetKey` (e.g. the filters) changes. */
export function usePagination(rows, { pageSize = DEFAULT_PAGE_SIZE, resetKey } = {}) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const result = useMemo(() => paginate(rows, page, pageSize), [rows, page, pageSize]);
  return { ...result, setPage, total: Array.isArray(rows) ? rows.length : 0, pageSize };
}

const PAGE_BUTTON_CLASS =
  'inline-flex items-center justify-center w-8 h-8 rounded-control border border-border hover:bg-surface-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60';

/** Previous / next buttons and "page x of y". Arrows follow the reading direction (RTL). */
export function Pagination({ page, pages, total, onChange, label = 'تنقل بين الصفحات' }) {
  if (pages <= 1) {
    return total > 0 ? <p className="px-4 py-3 text-xs text-content-muted">{`${total} سجل`}</p> : null;
  }
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 px-4 py-3 border-t border-border text-sm">
      <span className="text-content-muted">{`صفحة ${page} من ${pages} — ${total} سجل`}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="الصفحة السابقة"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className={PAGE_BUTTON_CLASS}
        >
          <ChevronRight aria-hidden="true" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
        </button>
        <button
          type="button"
          aria-label="الصفحة التالية"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className={PAGE_BUTTON_CLASS}
        >
          <ChevronLeft aria-hidden="true" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
        </button>
      </div>
    </nav>
  );
}

/** A search box with a magnifier icon. */
export function SearchInput({ label, value, onChange, placeholder, className = '' }) {
  return (
    <div className={cx('relative w-full sm:max-w-xs', className)}>
      <Search aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-content-muted pointer-events-none" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cx(FIELD_CLASS, 'ps-9')}
      />
    </div>
  );
}

/** A row of toggle buttons (only one pressed) used as a filter. */
export function FilterChips({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'px-3 py-1.5 rounded-full text-xs font-semibold border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
              active
                ? 'bg-accent-gradient border-transparent text-white shadow-glow'
                : 'border-border text-content-muted hover:text-content hover:bg-surface-muted'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A table with a sticky header, hover rows, skeleton rows while loading and an empty state.
 * columns: [{ key, header, render(row), className, headerClassName }]
 */
export function DataTable({
  columns,
  rows,
  rowKey = (row) => row.id,
  loading = false,
  caption,
  emptyTitle = 'لا توجد بيانات',
  emptyHint,
  emptyIcon,
  skeletonRows = 4,
  maxHeight = 'max-h-[34rem]',
  rowClassName
}) {
  const list = Array.isArray(rows) ? rows : [];
  const showEmpty = !loading && list.length === 0;
  return (
    <div className={cx('overflow-auto', maxHeight)}>
      <table className="w-full text-start text-sm border-separate border-spacing-0">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-10">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx(
                  'px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-content-muted',
                  'bg-surface/95 backdrop-blur border-b border-border whitespace-nowrap',
                  column.headerClassName
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: skeletonRows }, (_, index) => (
              <tr key={`skeleton-${index}`} aria-hidden="true">
                {columns.map((column) => (
                  <td key={column.key} className="px-4 py-3 border-b border-border/60">
                    <Skeleton className="h-4 w-full" />
                  </td>
                ))}
              </tr>
            ))}
          {!loading &&
            list.map((row, index) => (
              <MotionItem
                as="tr"
                key={rowKey(row)}
                index={index}
                className={cx('group transition-colors hover:bg-primary/5', rowClassName?.(row))}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cx('px-4 py-3 border-b border-border/60 align-middle', column.className)}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </MotionItem>
            ))}
        </tbody>
      </table>
      {loading && (
        <p role="status" className="sr-only">
          جارٍ التحميل...
        </p>
      )}
      {showEmpty && <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />}
    </div>
  );
}
