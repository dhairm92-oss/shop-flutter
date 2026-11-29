import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  FolderTree,
  Heart,
  LayoutDashboard,
  Package,
  Receipt,
  Ruler,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tags,
  Truck,
  Users
} from 'lucide-react';
import { ThemeProvider } from './core/themeContext';
import {
  ERROR_CODES,
  LOGIN_PATH,
  clearSession,
  loadSession,
  request,
  saveSession,
  setUnauthorizedHandler
} from './core/api';
import AdminLayout from './components/AdminLayout';
import { MotionRoot, PageTransition } from './design/motion';
import { ToastProvider } from './design/feedback';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import ProductsPage from './pages/ProductsPage';
import CategoriesPage from './pages/CategoriesPage';
import OrdersPage from './pages/OrdersPage';
import UsersPage from './pages/UsersPage';
import ReviewsPage from './pages/ReviewsPage';
import LegalAdminPage from './pages/LegalAdminPage';
import StoreCategoriesPage from './pages/StoreCategoriesPage';
import StoreFavoritesPage from './pages/StoreFavoritesPage';
import StoreCartsPage from './pages/StoreCartsPage';
import StoreCouriersPage from './pages/StoreCouriersPage';
import StoreOrdersPage from './pages/StoreOrdersPage';
import StoreSizesPage from './pages/StoreSizesPage';

function toList(data) {
  if (Array.isArray(data)) return data;
  const nested = data?.items ?? data?.data;
  if (Array.isArray(nested)) return nested;
  // the backend wraps lists by name: { categories: [...] }, { products: [...] }, { orders: [...] }
  const arrays = data && typeof data === 'object' ? Object.values(data).filter(Array.isArray) : [];
  return arrays.length === 1 ? arrays[0] : [];
}

function leaveLoginPath() {
  try {
    if (window.location.pathname === LOGIN_PATH) {
      window.history.replaceState(null, '', '/');
    }
  } catch {
    /* history unavailable: nothing to restore */
  }
}

// Each tab has its own address; the old store items screen now lives in the products page.
export const TAB_PATHS = {
  overview: '/',
  products: '/products',
  categories: '/categories',
  orders: '/orders',
  users: '/users',
  reviews: '/reviews',
  legal: '/legal',
  storeCategories: '/store/categories',
  storeFavorites: '/store/favorites',
  storeSizes: '/store/sizes',
  storeCarts: '/store/carts',
  storeOrders: '/store/orders',
  storeCouriers: '/store/couriers'
};
export const REDIRECTS = { '/store/items': '/products', '/overview': '/' };

/** Sidebar entries, in order. Every existing admin route stays reachable from here. */
export const NAV_ITEMS = [
  { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
  { id: 'products', label: 'المنتجات', icon: Package },
  { id: 'categories', label: 'التصنيفات', icon: Tags },
  { id: 'orders', label: 'الطلبات', icon: ShoppingCart },
  { id: 'users', label: 'المستخدمين', icon: Users },
  { id: 'reviews', label: 'التقييمات', icon: Star },
  { id: 'legal', label: 'السياسات القانونية', icon: FileText },
  { id: 'storeCategories', label: 'تصنيفات المتجر', icon: FolderTree },
  { id: 'storeFavorites', label: 'مفضلات المتجر', icon: Heart },
  { id: 'storeSizes', label: 'أحجام المتجر', icon: Ruler },
  { id: 'storeCarts', label: 'سلات المتجر', icon: ShoppingBag },
  { id: 'storeOrders', label: 'طلبات المتجر', icon: Receipt },
  { id: 'storeCouriers', label: 'المناديب', icon: Truck }
];

function currentPath() {
  try {
    return (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  } catch {
    return '/';
  }
}

function replacePath(path) {
  try {
    if (window.location.pathname !== path) window.history.replaceState(null, '', path);
  } catch {
    /* history unavailable: the selected tab is still shown */
  }
}

/** Picks the tab for the address bar, rewriting redirected addresses such as /store/items. */
export function initialTab() {
  const path = currentPath();
  const target = REDIRECTS[path] ?? path;
  if (target !== path) replacePath(target);
  const match = Object.entries(TAB_PATHS).find(([, tabPath]) => tabPath === target);
  return match ? match[0] : 'overview';
}

function Dashboard({ session, onLogout }) {
  const jwt = session.jwt;
  const [activeTab, setActiveTab] = useState(initialTab);
  const [productQuery, setProductQuery] = useState({ value: '', version: 0 });

  const selectTab = useCallback((tab, options = {}) => {
    setActiveTab(tab);
    if (tab === 'products' && typeof options.query === 'string') {
      setProductQuery((prev) => ({ value: options.query, version: prev.version + 1 }));
    }
    replacePath(TAB_PATHS[tab] ?? TAB_PATHS.overview);
  }, []);

  const handleSearch = useCallback((query) => selectTab('products', { query }), [selectTab]);

  const api = useMemo(() => {
    const call = (path, options = {}) => request(path, { ...options, jwt });
    const list = async (path) => toList(await call(path));
    return { call, list };
  }, [jwt]);

  return (
    <AdminLayout
      navItems={NAV_ITEMS}
      activeId={activeTab}
      onNavigate={selectTab}
      user={session.user}
      onLogout={onLogout}
      onSearch={handleSearch}
    >
      <PageTransition motionKey={activeTab}>
        {activeTab === 'overview' && <OverviewPage api={api} onNavigate={selectTab} />}
        {activeTab === 'products' && (
          <ProductsPage key={productQuery.version} api={api} initialQuery={productQuery.value} />
        )}
        {activeTab === 'categories' && <CategoriesPage api={api} />}
        {activeTab === 'orders' && <OrdersPage api={api} />}
        {activeTab === 'users' && <UsersPage api={api} />}
        {activeTab === 'reviews' && <ReviewsPage api={api} />}
        {activeTab === 'legal' && <LegalAdminPage api={api} />}
        {activeTab === 'storeCategories' && <StoreCategoriesPage />}
        {activeTab === 'storeFavorites' && <StoreFavoritesPage />}
        {activeTab === 'storeSizes' && <StoreSizesPage />}
        {activeTab === 'storeCarts' && <StoreCartsPage />}
        {activeTab === 'storeOrders' && <StoreOrdersPage />}
        {activeTab === 'storeCouriers' && <StoreCouriersPage />}
      </PageTransition>
    </AdminLayout>
  );
}

function AdminApp() {
  const [session, setSession] = useState(loadSession);

  useEffect(() => setUnauthorizedHandler(() => setSession(null)), []);

  const handleLoggedIn = useCallback((next) => {
    if (next?.user?.role !== 'ADMIN') {
      throw new Error(ERROR_CODES.NOT_ADMIN);
    }
    saveSession(next);
    leaveLoginPath();
    setSession(next);
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  if (!session) {
    return <LoginPage onLoggedIn={handleLoggedIn} />;
  }
  return <Dashboard session={session} onLogout={handleLogout} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionRoot>
        <ToastProvider>
          <AdminApp />
        </ToastProvider>
      </MotionRoot>
    </ThemeProvider>
  );
}
