import React, { useCallback, useState } from 'react';
import { LogOut, Moon, PanelRightClose, PanelRightOpen, Search, Sun } from 'lucide-react';
import { useTheme } from '../core/themeContext';
import { Avatar, IconButton, cx } from '../design/ui';

export const SIDEBAR_STORAGE_KEY = 'admin_sidebar_collapsed';
export const TABLET_QUERY = '(max-width: 1023px)';

function isTabletWidth() {
  try {
    return window.matchMedia(TABLET_QUERY).matches === true;
  } catch {
    return false;
  }
}

/** The saved choice, or an icon rail on tablet widths when nothing has been chosen yet. */
function readCollapsed() {
  try {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    /* storage unavailable: fall back to the viewport width */
  }
  return isTabletWidth();
}

function persistCollapsed(value) {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, value ? 'true' : 'false');
  } catch {
    /* storage unavailable: the choice lasts for this visit only */
  }
}

function ThemeToggle() {
  const { darkMode, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="تبديل المظهر"
      aria-pressed={darkMode}
      title={darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}
      className="inline-flex items-center gap-2 h-9 px-3 rounded-control border border-border bg-surface/70 text-sm font-medium text-content hover:bg-surface-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      {darkMode ? <Sun aria-hidden="true" className="w-4 h-4" /> : <Moon aria-hidden="true" className="w-4 h-4" />}
      <span className="hidden sm:inline">{darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}</span>
    </button>
  );
}

/** The signed-out frame (login): background glow and the theme toggle. */
function AuthFrame({ children }) {
  return (
    <div className="relative min-h-screen flex flex-col bg-background text-content transition-colors duration-200 overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 start-1/2 w-[36rem] h-[36rem] rounded-full bg-accent-gradient opacity-20 blur-3xl" />
      <header className="relative flex justify-end px-4 sm:px-6 py-4">
        <ThemeToggle />
      </header>
      <main className="relative flex-1 flex items-center justify-center px-4 pb-12">{children}</main>
    </div>
  );
}

function SidebarItem({ item, active, collapsed, onSelect }) {
  const Icon = item.icon;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        title={collapsed ? item.label : undefined}
        className={cx(
          'group relative w-full flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
          collapsed && 'justify-center',
          active ? 'bg-primary/10 text-primary' : 'text-content-muted hover:text-content hover:bg-surface-muted'
        )}
      >
        <span
          aria-hidden="true"
          data-active-indicator={active ? 'true' : undefined}
          className={cx(
            'absolute inset-y-1.5 start-0 w-1 rounded-full bg-accent-gradient transition-opacity',
            active ? 'opacity-100' : 'opacity-0'
          )}
        />
        {Icon && <Icon aria-hidden="true" className="w-5 h-5 shrink-0" />}
        <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
      </button>
    </li>
  );
}

/**
 * The dashboard shell: a collapsible sidebar (an icon rail when collapsed, and by default on
 * tablet widths) with an active indicator, and a top bar with search, the theme toggle,
 * the admin avatar and logout.
 * Without `navItems` it draws the signed-out frame used by the login page.
 */
export default function AdminLayout({
  children,
  navItems,
  activeId,
  onNavigate,
  brand = 'لوحة تحكم متجر الأزياء',
  brandSubtitle = 'Fashion Store Admin Dashboard',
  user,
  onLogout,
  onSearch
}) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [query, setQuery] = useState('');

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      persistCollapsed(!prev);
      return !prev;
    });
  }, []);

  if (!Array.isArray(navItems)) {
    return <AuthFrame>{children}</AuthFrame>;
  }

  const handleSearch = (event) => {
    event.preventDefault();
    onSearch?.(query.trim());
  };
  const userName = user?.name || user?.email || 'المشرف';

  return (
    <div className="min-h-screen flex bg-background text-content transition-colors duration-200">
      <aside
        aria-label="القائمة الجانبية"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cx(
          'sticky top-0 h-screen shrink-0 flex flex-col border-e border-border bg-surface/70 backdrop-blur-xl transition-[width] duration-200',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        <div className={cx('flex items-center gap-3 px-4 py-5', collapsed && 'justify-center px-2')}>
          <div className="w-10 h-10 shrink-0 rounded-2xl bg-accent-gradient text-white font-bold flex items-center justify-center text-lg shadow-glow">
            ع
          </div>
          <div className={collapsed ? 'sr-only' : 'min-w-0'}>
            <h1 className="text-base font-bold text-content truncate">{brand}</h1>
            <p className="text-xs text-content-muted truncate" dir="ltr">
              {brandSubtitle}
            </p>
          </div>
        </div>

        <nav aria-label="أقسام لوحة التحكم" className="flex-1 overflow-y-auto px-3">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <SidebarItem
                key={item.id}
                item={item}
                active={item.id === activeId}
                collapsed={collapsed}
                onSelect={(id) => onNavigate?.(id)}
              />
            ))}
          </ul>
        </nav>

        <div className={cx('p-3 border-t border-border', collapsed && 'flex justify-center')}>
          <IconButton
            icon={collapsed ? PanelRightOpen : PanelRightClose}
            label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          />
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 px-4 sm:px-6 py-3 border-b border-border bg-background/70 backdrop-blur-xl">
          <form role="search" onSubmit={handleSearch} className="relative flex-1 min-w-0 max-w-md">
            <Search aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-content-muted pointer-events-none" />
            <input
              type="search"
              aria-label="بحث في لوحة التحكم"
              placeholder="ابحث عن منتج..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full h-10 ps-9 pe-3 rounded-control border border-border bg-surface/80 text-sm text-content placeholder:text-content-muted outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </form>
          <div className="flex items-center gap-2 ms-auto shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-control border border-border bg-surface/70 text-sm font-medium text-content hover:bg-surface-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <LogOut aria-hidden="true" className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
            <Avatar name={userName} label="حساب المشرف" />
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 sm:px-6 py-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
