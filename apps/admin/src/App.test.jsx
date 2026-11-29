import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from './App';
import { SESSION_STORAGE_KEY } from './core/api';
import { ERROR_MESSAGES, FIELD_MESSAGES } from './core/validation';

function reply(status, body) {
  return { ok: status < 400, status, json: async () => body };
}

function loginResponse(role) {
  const body = Object.fromEntries([
    ['accessToken', crypto.randomUUID()],
    ['user', { id: 'usr-3', role, email: 'admin@fashionstore.com' }]
  ]);
  return reply(200, body);
}

function seedSession() {
  const jwt = crypto.randomUUID();
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ jwt }));
  return jwt;
}

function makeDb() {
  return {
    categories: [
      { id: 'cat-1', nameAr: 'أزياء رجالية', nameEn: 'Men Fashion', slug: 'men-fashion' },
      { id: 'cat-2', nameAr: 'أزياء نسائية', nameEn: 'Women Fashion', slug: 'women-fashion' }
    ],
    products: [
      {
        id: 'prod-1',
        categoryId: 'cat-1',
        titleAr: 'قميص كتان كاجوال بيج',
        titleEn: 'Casual Beige Linen Shirt',
        price: '189.99',
        stock: 25,
        images: []
      },
      {
        id: 'prod-2',
        categoryId: 'cat-1',
        titleAr: 'بنطال قطن كلاسيكي رمادي',
        titleEn: 'Classic Grey Cotton Trousers',
        price: '249.5',
        stock: 14,
        images: []
      }
    ],
    orders: [
      {
        id: 'ord-101',
        totalAmount: '379.98',
        status: 'PENDING',
        paymentStatus: 'PAID',
        user: { name: 'أحمد محمود' }
      }
    ],
    users: [
      { id: 'usr-1', name: 'أحمد محمود', email: 'ahmed@example.com', role: 'CUSTOMER' },
      { id: 'usr-3', name: 'مشرف المتجر', email: 'admin@fashionstore.com', role: 'ADMIN' }
    ],
    reviews: [
      {
        id: 'rev-2',
        productId: 'prod-2',
        rating: 4,
        comment: 'المقاس مناسب والخياطة ممتازة',
        user: { name: 'سارة خالد' }
      }
    ]
  };
}

function route(db, method, url, body) {
  const key = `${method} ${url}`;
  const reviewMatch = url.match(/^\/api\/reviews\/product\/(.+)$/);
  if (key === 'GET /api/products') return reply(200, db.products);
  if (key === 'POST /api/products') {
    db.products.push({ id: 'prod-new', ...body });
    return reply(201, { id: 'prod-new' });
  }
  if (method === 'PUT' && url.startsWith('/api/products/')) {
    const id = url.split('/').pop();
    db.products = db.products.map((p) => (p.id === id ? { ...p, ...body } : p));
    return reply(200, { id });
  }
  if (method === 'DELETE' && url.startsWith('/api/products/')) {
    db.products = db.products.filter((p) => p.id !== url.split('/').pop());
    return reply(200, {});
  }
  if (key === 'GET /api/categories') return reply(200, db.categories);
  if (key === 'POST /api/categories') {
    db.categories.push({ id: 'cat-new', ...body });
    return reply(201, { id: 'cat-new' });
  }
  if (key === 'GET /api/admin/orders') return reply(200, db.orders);
  if (method === 'PATCH' && url.startsWith('/api/admin/orders/')) return reply(200, {});
  if (key === 'GET /api/admin/users') return reply(200, db.users);
  if (reviewMatch && method === 'GET') {
    return reply(200, db.reviews.filter((r) => r.productId === reviewMatch[1]));
  }
  if (method === 'DELETE' && url.startsWith('/api/admin/reviews/')) return reply(200, {});
  return reply(404, { message: 'NOT_FOUND' });
}

function installApi(db, { unauthorized = false } = {}) {
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    if (unauthorized) return reply(401, { message: 'UNAUTHORIZED' });
    const body = init.body ? JSON.parse(init.body) : undefined;
    return route(db, init.method ?? 'GET', url, body);
  });
}

function callsTo(method, url) {
  return globalThis.fetch.mock.calls.filter(
    ([calledUrl, init]) => calledUrl === url && (init?.method ?? 'GET') === method
  );
}

function fillAndSubmitLogin() {
  fireEvent.change(screen.getByLabelText('البريد الإلكتروني'), {
    target: { value: 'admin@fashionstore.com' }
  });
  fireEvent.change(screen.getByLabelText('كلمة المرور'), {
    target: { value: crypto.randomUUID() }
  });
  fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
}

describe('تسجيل دخول الأدمن', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يعرض شاشة الدخول عند غياب الجلسة', () => {
    render(<App />);
    expect(screen.getByLabelText('البريد الإلكتروني')).toBeInTheDocument();
    expect(screen.getByLabelText('كلمة المرور')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /المنتجات/ })).not.toBeInTheDocument();
  });

  it('يكمل الدخول للأدمن ويعرض تبويبات لوحة التحكم', async () => {
    const db = makeDb();
    globalThis.fetch = vi.fn(async (url, init = {}) =>
      url === '/api/auth/login' ? loginResponse('ADMIN') : route(db, init.method ?? 'GET', url)
    );
    render(<App />);
    fillAndSubmitLogin();

    expect(await screen.findByRole('button', { name: /المنتجات/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /التصنيفات/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /الطلبات/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /المستخدمين/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /التقييمات/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'المنتجات' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'عناصر المتجر' })).not.toBeInTheDocument();
    expect(globalThis.fetch.mock.calls[0][0]).toBe('/api/auth/login');
  });

  it('يرفض الدخول إذا لم يكن الدور ADMIN', async () => {
    globalThis.fetch = vi.fn(async () => loginResponse('CUSTOMER'));
    render(<App />);
    fillAndSubmitLogin();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /المنتجات/ })).not.toBeInTheDocument();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('يعرض رسالة خطأ عند فشل الدخول ولا يظهر اللوحة', async () => {
    globalThis.fetch = vi.fn(async () => reply(401, { message: 'INVALID_CREDENTIALS' }));
    render(<App />);
    fillAndSubmitLogin();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /المنتجات/ })).not.toBeInTheDocument();
  });

  it('يبدل المظهر من شاشة الدخول ويحفظ الاختيار', () => {
    render(<App />);
    const themeBtn = screen.getByLabelText('تبديل المظهر');

    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('admin_theme')).toBe('dark');

    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('admin_theme')).toBe('light');
  });
});

describe('لوحة تحكم الأدمن - Fashion Store Admin', () => {
  let db;
  let jwt;

  beforeEach(() => {
    window.history.replaceState(null, '', '/products');
    localStorage.clear();
    document.documentElement.className = '';
    jwt = seedSession();
    db = makeDb();
    installApi(db);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يحمل المنتجات من الخادم باستخدام رمز JWT', async () => {
    render(<App />);
    expect(screen.getByText('لوحة تحكم متجر الأزياء')).toBeInTheDocument();
    expect(await screen.findByText('قميص كتان كاجوال بيج')).toBeInTheDocument();

    const [, init] = callsTo('GET', '/api/products')[0];
    expect(init.headers.Authorization).toBe(`Bearer ${jwt}`);
  });

  it('يتيح البحث في المنتجات', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.change(screen.getByLabelText('بحث عن منتج'), { target: { value: 'بنطال' } });
    expect(screen.queryByText('قميص كتان كاجوال بيج')).not.toBeInTheDocument();
    expect(screen.getByText('بنطال قطن كلاسيكي رمادي')).toBeInTheDocument();
  });

  it('يتيح إضافة منتج جديد عبر النافذة المنبثقة', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    fireEvent.change(screen.getByLabelText('الاسم بالعربية'), { target: { value: 'فستان مخملي فاخر' } });
    fireEvent.change(screen.getByLabelText('الاسم بالإنجليزية'), { target: { value: 'Luxury Velvet Dress' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '380' } });
    fireEvent.change(screen.getByLabelText('الكمية'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText('فستان مخملي فاخر')).toBeInTheDocument();
    const [, init] = callsTo('POST', '/api/products')[0];
    expect(init.headers.Authorization).toBe(`Bearer ${jwt}`);
    expect(JSON.parse(init.body)).toMatchObject({ categoryId: 'cat-1', price: 380, stock: 12 });
  });

  it('يعرض أخطاء الحقول بجانب كل حقل ولا يرسل الطلب', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('الكمية'), { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText(FIELD_MESSAGES.titleAr)).toBeInTheDocument();
    expect(screen.getByText(FIELD_MESSAGES.titleEn)).toBeInTheDocument();
    expect(screen.getByText(FIELD_MESSAGES.price)).toBeInTheDocument();
    expect(screen.getByText(FIELD_MESSAGES.stock)).toBeInTheDocument();
    expect(screen.getByLabelText('السعر')).toHaveAttribute('aria-invalid', 'true');
    expect(callsTo('POST', '/api/products')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '10' } });
    expect(screen.queryByText(FIELD_MESSAGES.price)).not.toBeInTheDocument();
  });

  it('يعرض رسالة الخادم عند رفض المنتج بحالة 400', async () => {
    globalThis.fetch = vi.fn(async (url, init = {}) => {
      if (init.method === 'POST') return reply(400, { message: 'السعر غير صالح من الخادم' });
      return route(db, init.method ?? 'GET', url);
    });
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    fireEvent.change(screen.getByLabelText('الاسم بالعربية'), { target: { value: 'فستان' } });
    fireEvent.change(screen.getByLabelText('الاسم بالإنجليزية'), { target: { value: 'Dress' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('الكمية'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText('السعر غير صالح من الخادم')).toBeInTheDocument();
  });

  it('يتيح تعديل منتج وحذفه', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByLabelText('تعديل قميص كتان كاجوال بيج'));
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(callsTo('PUT', '/api/products/prod-1')).toHaveLength(1));
    expect(await screen.findByText('150.00 ر.س')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('حذف قميص كتان كاجوال بيج'));
    await waitFor(() => expect(screen.queryByText('قميص كتان كاجوال بيج')).not.toBeInTheDocument());
    expect(callsTo('DELETE', '/api/products/prod-1')).toHaveLength(1);
  });

  it('يعرض التصنيفات مع عدد المنتجات ويتيح إضافة تصنيف', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /التصنيفات/ }));

    expect(await screen.findByText('Men Fashion')).toBeInTheDocument();
    expect(screen.getByLabelText('عدد منتجات أزياء رجالية')).toHaveTextContent('2');
    expect(screen.getByLabelText('عدد منتجات أزياء نسائية')).toHaveTextContent('0');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة قسم جديد' }));
    expect(screen.getByRole('dialog', { name: 'إضافة قسم جديد' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('اسم القسم بالعربية'), { target: { value: 'ملابس رياضية' } });
    fireEvent.change(screen.getByLabelText('اسم القسم بالإنجليزية'), { target: { value: 'Sportswear' } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة القسم' }));

    expect(await screen.findByText('Sportswear')).toBeInTheDocument();
    const [, init] = callsTo('POST', '/api/categories')[0];
    expect(JSON.parse(init.body)).toEqual({
      nameAr: 'ملابس رياضية',
      nameEn: 'Sportswear',
      slug: 'sportswear'
    });
  });

  it('يتيح تحديث حالة طلب للأدمن', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /الطلبات/ }));

    const statusSelect = await screen.findByLabelText('تحديث حالة الطلب ord-101');
    expect(statusSelect.value).toBe('PENDING');

    fireEvent.change(statusSelect, { target: { value: 'DELIVERED' } });
    await waitFor(() => expect(statusSelect.value).toBe('DELIVERED'));

    const [, init] = callsTo('PATCH', '/api/admin/orders/ord-101/status')[0];
    expect(JSON.parse(init.body)).toEqual({ status: 'DELIVERED' });
  });

  it('يتيح استعراض المستخدمين وحذف التقييمات', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /المستخدمين/ }));
    expect(await screen.findByText('admin@fashionstore.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /التقييمات/ }));
    expect(await screen.findByText('المقاس مناسب والخياطة ممتازة')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('حذف تقييم بنطال قطن كلاسيكي رمادي'));
    await waitFor(() =>
      expect(screen.queryByText('المقاس مناسب والخياطة ممتازة')).not.toBeInTheDocument()
    );
    expect(callsTo('DELETE', '/api/admin/reviews/rev-2')).toHaveLength(1);
  });
});

describe('أخطاء الشبكة والخادم', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يعرض رسالة انقطاع الاتصال عند فشل الشبكة دون رفض غير معالج', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    render(<App />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ERROR_MESSAGES.NETWORK_ERROR);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
  });

  it('يعرض رسالة خطأ الخادم عند استجابة 5xx ويبقي الجلسة', async () => {
    globalThis.fetch = vi.fn(async () => reply(503, { message: 'internal' }));
    render(<App />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(ERROR_MESSAGES.SERVER_ERROR);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
  });
});

describe('انتهاء الجلسة', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يمسح الجلسة ويعود إلى شاشة الدخول عند استجابة 401', async () => {
    installApi(makeDb(), { unauthorized: true });
    render(<App />);

    expect(await screen.findByLabelText('البريد الإلكتروني')).toBeInTheDocument();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole('button', { name: /المنتجات/ })).not.toBeInTheDocument();
  });
});

describe('صفحة منتجات واحدة بدل عناصر المتجر', () => {
  const API_BASE = 'http://localhost:4000';
  let db;
  let uploadReply;

  function installWithUploads() {
    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const method = init.method ?? 'GET';
      if (method === 'POST' && url === `${API_BASE}/api/admin/uploads`) return uploadReply();
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      return route(db, method, url, body);
    });
  }

  function uploadCalls() {
    return globalThis.fetch.mock.calls.filter(([url]) => url === `${API_BASE}/api/admin/uploads`);
  }

  function choosePicture(name = 'dress.png') {
    const file = new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('رفع صورة'), { target: { files: [file] } });
  }

  beforeEach(() => {
    window.history.replaceState(null, '', '/products');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
    db = makeDb();
    uploadReply = () => reply(201, { url: '/images/upload-dress.png' });
    installWithUploads();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يحوّل /store/items إلى /products ويعرض صفحة المنتجات', async () => {
    window.history.replaceState(null, '', '/store/items');
    render(<App />);

    expect(await screen.findByText('قميص كتان كاجوال بيج')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/products');
    expect(screen.getByRole('region', { name: 'قسم المنتجات' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'قسم عناصر المتجر' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'عناصر المتجر' })).not.toBeInTheDocument();
  });

  it('يحدّث العنوان عند تغيير التبويب ويفتح التبويب من العنوان', async () => {
    window.history.replaceState(null, '', '/');
    render(<App />);
    expect(await screen.findByRole('region', { name: 'قسم النظرة العامة' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'المنتجات' }));
    expect(window.location.pathname).toBe('/products');
    await screen.findByText('قميص كتان كاجوال بيج');
    fireEvent.click(screen.getByRole('button', { name: 'الطلبات' }));
    expect(window.location.pathname).toBe('/orders');
    cleanup();

    window.history.replaceState(null, '', '/categories');
    render(<App />);
    expect(await screen.findByRole('region', { name: 'قسم التصنيفات' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'قسم المنتجات' })).not.toBeInTheDocument();
  });

  it('يرفع صورة المنتج برمز الأدمن ويحفظ رابطها مع المنتج', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    fireEvent.change(screen.getByLabelText('الاسم بالعربية'), { target: { value: 'فستان صيفي' } });
    fireEvent.change(screen.getByLabelText('الاسم بالإنجليزية'), { target: { value: 'Summer Dress' } });
    fireEvent.change(screen.getByLabelText('السعر'), { target: { value: '220' } });
    fireEvent.change(screen.getByLabelText('الكمية'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('التصنيف'), { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText('رمز الأدمن (لرفع الصور)'), { target: { value: 'tok' } });
    choosePicture();

    await waitFor(() => expect(uploadCalls()).toHaveLength(1));
    const [, uploadInit] = uploadCalls()[0];
    expect(uploadInit.headers['x-admin-token']).toBe('tok');
    expect(uploadInit.body instanceof FormData).toBe(true);
    expect(uploadInit.body.get('image').name).toBe('dress.png');
    expect(localStorage.getItem('admin_token')).toBe('tok');

    const preview = await screen.findByAltText('معاينة صورة المنتج');
    expect(preview.getAttribute('src')).toBe(`${API_BASE}/images/upload-dress.png`);
    expect(screen.getByLabelText('رابط الصورة')).toHaveValue('/images/upload-dress.png');

    const save = screen.getByRole('button', { name: 'حفظ' });
    await waitFor(() => expect(save).not.toBeDisabled());
    fireEvent.click(save);

    expect(await screen.findByText('فستان صيفي')).toBeInTheDocument();
    const [, init] = callsTo('POST', '/api/products')[0];
    expect(JSON.parse(init.body)).toMatchObject({
      categoryId: 'cat-2',
      price: 220,
      stock: 5,
      images: ['/images/upload-dress.png']
    });
    const rowImage = screen.getByAltText('Summer Dress');
    expect(rowImage.getAttribute('src')).toBe(`${API_BASE}/images/upload-dress.png`);
  });

  it('يطلب رمز الأدمن قبل رفع الصورة ولا يرسل الطلب', async () => {
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    choosePicture();

    expect(await screen.findByText('أدخل رمز الأدمن أولاً لرفع الصورة')).toBeInTheDocument();
    expect(uploadCalls()).toHaveLength(0);
  });

  it('يعرض رسالة الحجم الكبير عند رفض الصورة بحالة 413', async () => {
    uploadReply = () => reply(413, { error: 'FILE_TOO_LARGE', code: 'FILE_TOO_LARGE' });
    localStorage.setItem('admin_store_token', 'tok');
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    choosePicture('huge.png');

    expect(
      await screen.findByText('حجم الصورة كبير جداً، الحد الأقصى المسموح به هو 10 ميجابايت')
    ).toBeInTheDocument();
    expect(screen.queryByAltText('معاينة صورة المنتج')).not.toBeInTheDocument();
  });

  it('يبقي صورة المنتج الحالية عند التعديل ويرسلها كما هي', async () => {
    db.products[0].images = ['/images/shirt.png'];
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByLabelText('تعديل قميص كتان كاجوال بيج'));
    expect(screen.getByAltText('معاينة صورة المنتج').getAttribute('src')).toBe(
      `${API_BASE}/images/shirt.png`
    );
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(callsTo('PUT', '/api/products/prod-1')).toHaveLength(1));
    const [, init] = callsTo('PUT', '/api/products/prod-1')[0];
    expect(JSON.parse(init.body).images).toEqual(['/images/shirt.png']);
  });
});

describe('التصميم الجديد للوحة التحكم', () => {
  let db;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
    db = makeDb();
    installApi(db);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function openSection(name) {
    fireEvent.click(screen.getByRole('button', { name }));
  }

  it('يفتح على صفحة النظرة العامة ببطاقات الأرقام من نقاط النهاية الحالية', async () => {
    render(<App />);
    expect(await screen.findByLabelText('المنتجات: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('الطلبات: 1')).toBeInTheDocument();
    expect(screen.getByLabelText('المستخدمون: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('الإيرادات: 379.98 ر.س')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'نظرة عامة' })).toHaveAttribute('aria-current', 'page');
    expect(callsTo('GET', '/api/admin/orders')).toHaveLength(1);
    expect(callsTo('GET', '/api/admin/users')).toHaveLength(1);
  });

  it('ينتقل من أحدث الطلبات إلى صفحة الطلبات', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'عرض الطلب ord-101' }));
    expect(await screen.findByLabelText('تحديث حالة الطلب ord-101')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/orders');
  });

  it('البحث العلوي يفتح المنتجات بالكلمة المكتوبة', async () => {
    render(<App />);
    await screen.findByLabelText('المنتجات: 2');
    fireEvent.change(screen.getByLabelText('بحث في لوحة التحكم'), { target: { value: 'بنطال' } });
    fireEvent.submit(screen.getByRole('search'));

    expect(await screen.findByText('بنطال قطن كلاسيكي رمادي')).toBeInTheDocument();
    expect(screen.queryByText('قميص كتان كاجوال بيج')).not.toBeInTheDocument();
    expect(screen.getByLabelText('بحث عن منتج')).toHaveValue('بنطال');
  });

  it('يطوي القائمة الجانبية ويبقي كل الأقسام متاحة', async () => {
    render(<App />);
    await screen.findByLabelText('المنتجات: 2');
    fireEvent.click(screen.getByRole('button', { name: 'طي القائمة' }));
    for (const name of ['المنتجات', 'التصنيفات', 'الطلبات', 'المستخدمين', 'التقييمات', 'السياسات القانونية', 'تصنيفات المتجر', 'مفضلات المتجر']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    openSection('الطلبات');
    expect(await screen.findByLabelText('تحديث حالة الطلب ord-101')).toBeInTheDocument();
  });

  it('يفلتر المنتجات حسب التصنيف والمخزون ويقسمها على صفحات', async () => {
    db.products = Array.from({ length: 12 }, (_, index) => ({
      id: `p-${index + 1}`,
      categoryId: index < 11 ? 'cat-1' : 'cat-2',
      titleAr: `منتج رقم ${index + 1}`,
      titleEn: `Product ${index + 1}`,
      price: 10,
      stock: index === 0 ? 0 : index === 1 ? 3 : 20,
      images: []
    }));
    window.history.replaceState(null, '', '/products');
    render(<App />);
    expect(await screen.findByText('منتج رقم 1')).toBeInTheDocument();
    expect(screen.queryByText('منتج رقم 11')).not.toBeInTheDocument();
    expect(screen.getByText('صفحة 1 من 2 — 12 سجل')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'الصفحة التالية' }));
    expect(screen.getByText('منتج رقم 11')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('فلتر التصنيف'), { target: { value: 'cat-2' } });
    expect(screen.getByText('منتج رقم 12')).toBeInTheDocument();
    expect(screen.queryByText('منتج رقم 1')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('فلتر التصنيف'), { target: { value: 'ALL' } });
    fireEvent.change(screen.getByLabelText('فلتر المخزون'), { target: { value: 'OUT' } });
    expect(screen.getByText('منتج رقم 1')).toBeInTheDocument();
    expect(screen.queryByText('منتج رقم 2')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('فلتر المخزون'), { target: { value: 'LOW' } });
    expect(screen.getByText('منتج رقم 2')).toBeInTheDocument();
    expect(screen.getByText('3 قطعة')).toHaveAttribute('data-stock', 'LOW');
  });

  it('يفتح نموذج المنتج في درج جانبي ويغلقه بزر Escape ويظهر إشعار النجاح', async () => {
    window.history.replaceState(null, '', '/products');
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');

    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    const drawer = screen.getByRole('dialog', { name: 'منتج جديد' });
    expect(document.activeElement).toBe(screen.getByLabelText('الاسم بالعربية'));
    fireEvent.keyDown(drawer, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('حذف قميص كتان كاجوال بيج'));
    expect(await screen.findByText('تم حذف المنتج')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق الإشعار' }));
    expect(screen.queryByText('تم حذف المنتج')).not.toBeInTheDocument();
  });

  it('يبحث في التصنيفات', async () => {
    window.history.replaceState(null, '', '/categories');
    render(<App />);
    expect(await screen.findByText('Men Fashion')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('بحث في التصنيفات'), { target: { value: 'women' } });
    expect(screen.getByText('Women Fashion')).toBeInTheDocument();
    expect(screen.queryByText('Men Fashion')).not.toBeInTheDocument();
  });

  it('يعرض حالة الطلب كشارة ويبحث ويفتح التفاصيل في درج ويظهر إشعار التحديث', async () => {
    db.orders.push({
      id: 'ord-202',
      totalAmount: '99',
      status: 'SHIPPED',
      paymentStatus: 'PAID',
      user: { name: 'سارة خالد' },
      items: [{ id: 'it-1', productId: 'prod-1', quantity: 2, product: { titleAr: 'قميص كتان كاجوال بيج' } }]
    });
    window.history.replaceState(null, '', '/orders');
    render(<App />);
    await screen.findByLabelText('تحديث حالة الطلب ord-101');
    expect(document.querySelector('[data-status="SHIPPED"]')).toHaveTextContent('تم الشحن');

    fireEvent.change(screen.getByLabelText('بحث في الطلبات'), { target: { value: 'سارة' } });
    expect(screen.queryByLabelText('تحديث حالة الطلب ord-101')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('عرض تفاصيل الطلب ord-202'));
    const drawer = screen.getByRole('dialog', { name: 'تفاصيل الطلب' });
    expect(drawer).toHaveTextContent('قميص كتان كاجوال بيج × 2');
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق التفاصيل' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('بحث في الطلبات'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'تم الشحن' }));
    expect(screen.getByRole('button', { name: 'تم الشحن' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('تحديث حالة الطلب ord-101')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('تحديث حالة الطلب ord-202'), { target: { value: 'DELIVERED' } });
    expect(await screen.findByText('تم تحديث حالة الطلب')).toBeInTheDocument();
  });

  it('يفلتر المستخدمين حسب الدور ويعرض شارة الدور', async () => {
    window.history.replaceState(null, '', '/users');
    render(<App />);
    expect(await screen.findByText('ahmed@example.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'المشرفون' }));
    expect(screen.queryByText('ahmed@example.com')).not.toBeInTheDocument();
    expect(screen.getByText('admin@fashionstore.com')).toBeInTheDocument();
    expect(document.querySelector('[data-role="ADMIN"]')).toHaveTextContent('مشرف');
  });

  it('يفلتر التقييمات بالنجوم ويعرض حالة فارغة', async () => {
    window.history.replaceState(null, '', '/reviews');
    render(<App />);
    expect(await screen.findByText('المقاس مناسب والخياطة ممتازة')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 من 5 نجوم' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('فلتر النجوم'), { target: { value: '5' } });
    expect(screen.queryByText('المقاس مناسب والخياطة ممتازة')).not.toBeInTheDocument();
    expect(screen.getByText('لا توجد تقييمات مطابقة')).toBeInTheDocument();
  });
});

describe('صفحة الدخول الجديدة', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يعرض شكلاً ثلاثي الأبعاد متحركاً خلف بطاقة دخول زجاجية', () => {
    render(<App />);
    const card = screen.getByRole('region', { name: 'بطاقة تسجيل الدخول' });
    expect(card.className).toContain('glass-panel');
    const shape = screen.getByTestId('animated-shape');
    expect(shape).toHaveAttribute('aria-hidden', 'true');
    expect(shape).toHaveAttribute('data-animated', 'true');
    expect(shape.querySelectorAll('[data-face]')).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'تبديل المظهر' })).toBeInTheDocument();
  });

  it('يوقف حركة الشكل عند تفعيل تقليل الحركة', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    }));
    render(<App />);
    expect(screen.getByTestId('animated-shape')).toHaveAttribute('data-animated', 'false');
  });

  it('يظهر كلمة المرور ويخفيها بدون تغيير طريقة الدخول', async () => {
    const db = makeDb();
    globalThis.fetch = vi.fn(async (url, init = {}) =>
      url === '/api/auth/login' ? loginResponse('ADMIN') : route(db, init.method ?? 'GET', url)
    );
    render(<App />);
    const pwd = screen.getByLabelText('كلمة المرور');
    expect(pwd).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'إظهار كلمة المرور' }));
    expect(pwd).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'إخفاء كلمة المرور' }));
    expect(pwd).toHaveAttribute('type', 'password');

    fillAndSubmitLogin();
    expect(await screen.findByRole('button', { name: 'نظرة عامة' })).toBeInTheDocument();
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY)).jwt).toEqual(expect.any(String));
  });

  it('يعطّل زر الدخول أثناء الإرسال', async () => {
    let finish;
    globalThis.fetch = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    render(<App />);
    fillAndSubmitLogin();
    const button = screen.getByRole('button', { name: 'تسجيل الدخول' });
    expect(button).toBeDisabled();
    expect(button.closest('form')).toHaveAttribute('aria-busy', 'true');
    finish(reply(401, { message: 'INVALID_CREDENTIALS' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('البريد الإلكتروني أو كلمة المرور غير صحيحة');
    expect(button).not.toBeDisabled();
  });
});

describe('الصفحات المتبقية بالتصميم الجديد', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('يفتح السياسات وتصنيفات المتجر ومفضلات المتجر داخل القالب الجديد', async () => {
    const db = makeDb();
    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url).replace('http://localhost:4000', '');
      if (path === '/api/legal') {
        return reply(200, { documents: [{ id: 'l1', slug: 'terms', title: 'الشروط', content: 'نص', updatedAt: null }] });
      }
      if (path === '/api/store/categories') return reply(200, { categories: [{ id: 's1', name: 'Tshirts' }] });
      if (path === '/api/admin/store/favorites') return reply(200, { favorites: [] });
      return route(db, init.method ?? 'GET', path);
    });
    render(<App />);
    await screen.findByLabelText('المنتجات: 2');

    fireEvent.click(screen.getByRole('button', { name: 'السياسات القانونية' }));
    expect(await screen.findByRole('heading', { name: 'السياسات والمستندات القانونية' })).toBeInTheDocument();
    expect(await screen.findByText('الشروط')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/legal');

    fireEvent.click(screen.getByRole('button', { name: 'تصنيفات المتجر' }));
    expect(await screen.findByText('Tshirts')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تصنيفات المتجر' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'مفضلات المتجر' }));
    expect(await screen.findByText('لا توجد مفضلات بعد')).toBeInTheDocument();
    expect(screen.getByLabelText('إجمالي المفضلات: 0')).toBeInTheDocument();
  });
});

describe('رمز الأدمن موحّد لكل الصفحات', () => {
  const API_BASE = 'http://localhost:4000';
  let db;

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    document.documentElement.className = '';
    seedSession();
    db = makeDb();
    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url).replace(API_BASE, '');
      if (path === '/api/admin/store/favorites') {
        const ok = init.headers?.['x-admin-token'] === 'tok-123';
        return ok
          ? reply(200, { favorites: [{ id: 'f1', deviceId: 'device-1', itemId: 'i1', item: { regularFitSlogan: 'Black Tee' } }] })
          : reply(401, { message: 'unauthorized' });
      }
      if (path === '/api/store/categories') return reply(200, { categories: [] });
      return route(db, init.method ?? 'GET', path);
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('مفضلات المتجر تستعمل الرمز المحفوظ سابقاً من صفحة المنتجات بدون كتابته مرة ثانية', async () => {
    localStorage.setItem('admin_store_token', 'tok-123');
    window.history.replaceState(null, '', '/store/favorites');
    render(<App />);
    expect((await screen.findAllByText('Black Tee')).length).toBeGreaterThan(0);
    expect(screen.queryByText('رمز الأدمن غير صحيح أو مفقود')).not.toBeInTheDocument();
    expect(localStorage.getItem('admin_token')).toBe('tok-123');
    expect(localStorage.getItem('admin_store_token')).toBeNull();
  });

  it('الرمز المكتوب بصفحة المنتجات يظهر ويُستعمل بتصنيفات المتجر والمفضلات', async () => {
    window.history.replaceState(null, '', '/products');
    render(<App />);
    await screen.findByText('قميص كتان كاجوال بيج');
    fireEvent.click(screen.getByRole('button', { name: 'إضافة منتج' }));
    fireEvent.change(screen.getByLabelText('رمز الأدمن (لرفع الصور)'), { target: { value: ' tok-123 ' } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'تصنيفات المتجر' }));
    expect(await screen.findByLabelText('رمز الأدمن')).toHaveValue('tok-123');

    fireEvent.click(screen.getByRole('button', { name: 'مفضلات المتجر' }));
    expect((await screen.findAllByText('Black Tee')).length).toBeGreaterThan(0);
    const favoriteCalls = globalThis.fetch.mock.calls.filter(([url]) => String(url).endsWith('/api/admin/store/favorites'));
    expect(favoriteCalls.at(-1)[1].headers['x-admin-token']).toBe('tok-123');
  });
});
