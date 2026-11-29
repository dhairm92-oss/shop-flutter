import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORE_TOKEN_KEY,
  StoreApiError,
  createStoreItem,
  createStoreSize,
  deleteStoreAddress,
  deleteStoreCart,
  deleteStoreSize,
  extractItem,
  extractList,
  listStoreAddresses,
  listStoreCarts,
  listStoreItemSizes,
  listStoreOrders,
  listStoreItems,
  listStoreSizes,
  loadAdminToken,
  resolveImageUrl,
  saveAdminToken,
  storeRequest,
  updateStoreItem,
  updateStoreSize,
  uploadImage,
  uploadStoreImage
} from './storeApi';

function jsonResponse(status, data) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

describe('storeApi', () => {
  beforeEach(() => {
    localStorage.clear();
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { items: [{ id: '1' }] }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the admin token in localStorage', () => {
    const activeToken = 'auth-' + Math.random();
    saveAdminToken(activeToken);
    expect(localStorage.getItem(STORE_TOKEN_KEY)).toBe(activeToken);
    expect(loadAdminToken()).toBe(activeToken);
    saveAdminToken('');
    expect(loadAdminToken()).toBe('');
  });

  it('sends x-admin-token and uses the default API base', async () => {
    const adminAuth = 'hdr-' + Math.random();
    await storeRequest('/api/admin/store/favorites', { token: adminAuth });
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/admin/store/favorites');
    expect(init.headers['x-admin-token']).toBe(adminAuth);
  });

  it('omits the header without a token', async () => {
    await storeRequest('/api/store/items');
    const [, init] = globalThis.fetch.mock.calls[0];
    expect(init.headers['x-admin-token']).toBeUndefined();
  });

  it('lists items from the wrapped response', async () => {
    expect(await listStoreItems()).toEqual([{ id: '1' }]);
  });

  it('posts the payload as JSON', async () => {
    const itemAuth = 'tok-' + Math.random();
    await createStoreItem({ regularFitSlogan: 'A' }, { token: itemAuth });
    const [, init] = globalThis.fetch.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ regularFitSlogan: 'A' });
  });

  it('sends the uploaded imageUrl when updating a store item', async () => {
    await updateStoreItem('item-1', {
      regularFitSlogan: 'Loose Fit',
      price: '$30',
      category: 'Men',
      imageUrl: '/images/new.png'
    });
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/admin/store/items/item-1');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      regularFitSlogan: 'Loose Fit',
      price: '$30',
      category: 'Men',
      imageUrl: '/images/new.png'
    });
    expect(JSON.parse(init.body).image).toBeUndefined();
  });

  it('throws StoreApiError with the status on failure', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(401, { message: 'Unauthorized' }));
    await expect(storeRequest('/x')).rejects.toMatchObject({ status: 401, message: 'Unauthorized' });
    await expect(storeRequest('/x')).rejects.toBeInstanceOf(StoreApiError);
  });

  it('wraps network failures', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('down');
    });
    await expect(storeRequest('/x')).rejects.toMatchObject({ status: 0, message: 'NETWORK_ERROR' });
  });

  it('extracts lists from several shapes', () => {
    expect(extractList([1], 'items')).toEqual([1]);
    expect(extractList({ items: [2] }, 'items')).toEqual([2]);
    expect(extractList({ other: [3] }, 'items')).toEqual([3]);
    expect(extractList(null, 'items')).toEqual([]);
  });

  it('extracts a single item from a data envelope', () => {
    expect(extractItem({ data: { id: '1', imageUrl: '/images/a.png' } })).toEqual({
      id: '1',
      imageUrl: '/images/a.png'
    });
    expect(extractItem({ id: '2' })).toEqual({ id: '2' });
    expect(extractItem([{ id: '3' }])).toBeNull();
    expect(extractItem(null)).toBeNull();
  });

  it('uploads an image as multipart form data with the admin token', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { url: '/images/picture.png' }));
    const file = new File([new Uint8Array([1, 2, 3])], 'picture.png', { type: 'image/png' });
    const uploadAuth = 'upload-' + Math.random();

    await expect(uploadStoreImage(file, { token: uploadAuth })).resolves.toEqual({
      url: '/images/picture.png'
    });

    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/admin/uploads');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`Bearer ${uploadAuth}`);
    expect(init.headers['x-admin-token']).toBe(uploadAuth);
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.body instanceof FormData).toBe(true);
    expect(init.body.get('image').name).toBe('picture.png');
  });

  it('exposes uploadImage with the same admin token header', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { url: '/images/picture.png' }));
    const file = new File([new Uint8Array([1])], 'picture.png', { type: 'image/png' });
    const wrapperAuth = 'wrapper-' + Math.random();

    await uploadImage(file, { token: wrapperAuth });

    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/admin/uploads');
    expect(init.headers['x-admin-token']).toBe(wrapperAuth);
    expect(init.headers.Authorization).toBe(`Bearer ${wrapperAuth}`);
  });

  it('throws StoreApiError when the upload is rejected', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(400, { error: 'Only images are allowed' }));
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' });
    const errAuth = 'err-' + Math.random();

    await expect(uploadStoreImage(file, { token: errAuth })).rejects.toMatchObject({
      status: 400,
      message: 'Only images are allowed'
    });
  });

  it('keeps the stable code and Arabic message of a rejected large upload', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(413, {
        error: 'FILE_TOO_LARGE',
        code: 'FILE_TOO_LARGE',
        message: 'Image exceeds the maximum size of 10 MB',
        messageAr: 'حجم الصورة يتجاوز الحد الأقصى المسموح به وهو 10 MB'
      })
    );
    const file = new File([new Uint8Array([1])], 'big.png', { type: 'image/png' });
    const largeAuth = 'large-' + Math.random();

    await expect(uploadStoreImage(file, { token: largeAuth })).rejects.toMatchObject({
      status: 413,
      code: 'FILE_TOO_LARGE'
    });
  });

  it('resolves root-relative image urls against the API base', () => {
    expect(resolveImageUrl('/images/picture.png')).toBe(
      'http://localhost:4000/images/picture.png'
    );
  });

  it('keeps absolute, data and blob image urls untouched', () => {
    expect(resolveImageUrl('https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png'
    );
    expect(resolveImageUrl('http://cdn.example.com/a.png')).toBe('http://cdn.example.com/a.png');
    expect(resolveImageUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(resolveImageUrl('blob:http://localhost:4000/abc')).toBe(
      'blob:http://localhost:4000/abc'
    );
  });

  it('does not duplicate slashes for an already joined image url', () => {
    expect(resolveImageUrl('http://localhost:4000/images/a.png')).toBe(
      'http://localhost:4000/images/a.png'
    );
    expect(resolveImageUrl('')).toBe('');
  });

  describe('sizes', () => {
    const sizes = [{ id: 's1', itemId: 'i 1', title: 'S', sortOrder: 0 }];

    it('lists the sizes of one item from { sizes }', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { sizes }));
      expect(await listStoreItemSizes('i 1')).toEqual(sizes);
      expect(globalThis.fetch.mock.calls[0][0]).toBe('http://localhost:4000/api/store/items/i%201/sizes');
    });

    it('lists every size for the admin with the token', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { sizes }));
      const sizeAuth = 'sz-' + Math.random();
      expect(await listStoreSizes({ token: sizeAuth })).toEqual(sizes);
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://localhost:4000/api/admin/store/sizes');
      expect(init.headers['x-admin-token']).toBe(sizeAuth);
    });

    it('creates, updates and deletes sizes with the admin token', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { size: sizes[0] }));
      const sizeAuth = 'sz-' + Math.random();
      await createStoreSize('i1', { title: 'XL' }, { token: sizeAuth });
      await updateStoreSize('s1', { title: 'XS', sortOrder: 0 }, { token: sizeAuth });
      await deleteStoreSize('s1', { token: sizeAuth });
      const calls = globalThis.fetch.mock.calls;
      expect(calls.map(([url, init]) => [url, init.method])).toEqual([
        ['http://localhost:4000/api/admin/store/sizes', 'POST'],
        ['http://localhost:4000/api/admin/store/sizes/s1', 'PUT'],
        ['http://localhost:4000/api/admin/store/sizes/s1', 'DELETE']
      ]);
      expect(JSON.parse(calls[0][1].body)).toEqual({ title: 'XL', itemId: 'i1' });
      expect(JSON.parse(calls[1][1].body)).toEqual({ title: 'XS', sortOrder: 0 });
      expect(calls.every(([, init]) => init.headers['x-admin-token'] === sizeAuth)).toBe(true);
    });

    it('keeps the error code of a failed size call', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(400, { error: 'VALIDATION', message: 'title is required' }));
      await expect(createStoreSize('i1', { title: '' })).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION',
        message: 'title is required'
      });
    });
  });
  describe('carts', () => {
    const lines = [{ id: 'c1', deviceId: 'dev-1', itemId: 'i1', itemTitle: 'Tee', size: 'M', quantity: 2 }];

    it('lists every cart line for the admin with the token', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { data: lines }));
      const cartAuth = 'cart-' + Math.random();
      expect(await listStoreCarts({ token: cartAuth })).toEqual(lines);
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://localhost:4000/api/admin/store/cart');
      expect(init.headers['x-admin-token']).toBe(cartAuth);
    });

    it('deletes a cart line by id', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { data: lines[0] }));
      await deleteStoreCart('c 1', { token: 'tok' });
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://localhost:4000/api/admin/store/cart/c%201');
      expect(init.method).toBe('DELETE');
    });
  });
  it('lists every store order for the admin with the token', async () => {
    const orders = [{ id: 'o1', deviceId: 'dev-1', total: 3760 }];
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { data: orders }));
    const orderAuth = 'ord-' + Math.random();
    expect(await listStoreOrders({ token: orderAuth })).toEqual(orders);
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/admin/store/orders');
    expect(init.headers['x-admin-token']).toBe(orderAuth);
  });
  describe('addresses', () => {
    const addresses = [{ id: 'a1', deviceId: 'dev-1', title: 'Home', fullAddress: '1 Main St', isDefault: true }];

    it('lists every saved address for the admin with the token', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { data: addresses }));
      const addrAuth = 'addr-' + Math.random();
      expect(await listStoreAddresses({ token: addrAuth })).toEqual(addresses);
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://localhost:4000/api/admin/store/addresses');
      expect(init.headers['x-admin-token']).toBe(addrAuth);
    });

    it('deletes an address by id', async () => {
      globalThis.fetch = vi.fn(async () => jsonResponse(200, { data: addresses[0] }));
      await deleteStoreAddress('a 1', { token: 'tok' });
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://localhost:4000/api/admin/store/addresses/a%201');
      expect(init.method).toBe('DELETE');
    });
  });
});
