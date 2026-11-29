import { ADMIN_TOKEN_STORAGE_KEY } from './adminToken';

export const STORE_TOKEN_KEY = ADMIN_TOKEN_STORAGE_KEY;
export const DEFAULT_API_URL = 'http://localhost:4000';
export const FILE_TOO_LARGE_CODE = 'FILE_TOO_LARGE';

const ERROR_FALLBACK = 'REQUEST_FAILED';
const ABSOLUTE_IMAGE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

export class StoreApiError extends Error {
  constructor(message, status, details = {}) {
    super(message);
    this.name = 'StoreApiError';
    this.status = status;
    if (details.code) this.code = details.code;
    if (details.messageAr) this.messageAr = details.messageAr;
  }
}

export function apiBaseUrl() {
  const configured = import.meta.env?.VITE_API_URL;
  return (configured || DEFAULT_API_URL).replace(/\/+$/, '');
}

function apiBase() {
  return apiBaseUrl();
}

export function resolveImageUrl(value) {
  if (!value) return '';
  const url = String(value).trim();
  if (!url) return '';
  if (ABSOLUTE_IMAGE_URL.test(url)) return url;
  if (!url.startsWith('/')) return url;
  return `${apiBaseUrl()}${url}`;
}

// The token is kept in one shared place for every page (see core/adminToken.js).
export { loadAdminToken, saveAdminToken } from './adminToken';

async function parseBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function storeRequest(path, options = {}) {
  const { token, body, method = 'GET' } = options;
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['x-admin-token'] = token;

  let response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new StoreApiError('NETWORK_ERROR', 0);
  }

  const data = await parseBody(response);
  if (!response.ok) {
    // size endpoints answer { error: 'NOT_FOUND', message }: keep the code next to the message
    const code = typeof data?.error === 'string' && /^[A-Z_]+$/.test(data.error) ? data.error : undefined;
    throw new StoreApiError(data?.message ?? data?.error ?? ERROR_FALLBACK, response.status, { code });
  }
  return data;
}

export async function uploadStoreImage(file, options = {}) {
  if (!file) {
    throw new StoreApiError('FILE_REQUIRED', 400);
  }

  const formData = new FormData();
  formData.append('image', file, file.name || 'image');

  const headers = {};
  const bearerToken = typeof options.token === 'string' ? options.token.trim() : '';
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
    headers['x-admin-token'] = bearerToken;
  }

  let response;
  try {
    response = await fetch(`${apiBase()}/api/admin/uploads`, {
      method: 'POST',
      headers,
      body: formData
    });
  } catch {
    throw new StoreApiError('NETWORK_ERROR', 0);
  }

  const data = await parseBody(response);
  if (!response.ok) {
    const code =
      data?.code ?? (response.status === 413 ? FILE_TOO_LARGE_CODE : undefined);
    throw new StoreApiError(
      data?.error ?? data?.message ?? ERROR_FALLBACK,
      response.status,
      { code, messageAr: data?.messageAr }
    );
  }
  return data;
}

export function uploadImage(file, options = {}) {
  return uploadStoreImage(file, options);
}

export function extractList(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  const arrays = data && typeof data === 'object' ? Object.values(data).filter(Array.isArray) : [];
  return arrays.length === 1 ? arrays[0] : [];
}

export function extractItem(data) {
  const candidate = data?.data ?? data;
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
    return candidate;
  }
  return null;
}

export async function listStoreItems(options) {
  return extractList(await storeRequest('/api/store/items', options), 'items');
}

export function createStoreItem(payload, options = {}) {
  return storeRequest('/api/admin/store/items', { ...options, method: 'POST', body: payload });
}

export function updateStoreItem(id, payload, options = {}) {
  return storeRequest(`/api/admin/store/items/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PUT',
    body: payload
  });
}

export function deleteStoreItem(id, options = {}) {
  return storeRequest(`/api/admin/store/items/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE'
  });
}

export async function listStoreCategories(options) {
  return extractList(await storeRequest('/api/store/categories', options), 'categories');
}

export function createStoreCategory(payload, options = {}) {
  return storeRequest('/api/admin/store/categories', { ...options, method: 'POST', body: payload });
}

export function updateStoreCategory(id, payload, options = {}) {
  return storeRequest(`/api/admin/store/categories/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PUT',
    body: payload
  });
}

export function deleteStoreCategory(id, options = {}) {
  return storeRequest(`/api/admin/store/categories/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE'
  });
}

export async function listStoreFavorites(options) {
  return extractList(await storeRequest('/api/admin/store/favorites', options), 'favorites');
}

/** Every size of every item, with the item's title (admin only). */
export async function listStoreSizes(options) {
  return extractList(await storeRequest('/api/admin/store/sizes', options), 'sizes');
}

export async function listStoreItemSizes(itemId, options) {
  return extractList(
    await storeRequest(`/api/store/items/${encodeURIComponent(itemId)}/sizes`, options),
    'sizes'
  );
}

/** Creates a size for an item: the backend route is POST /api/admin/store/sizes with the itemId in the body. */
export function createStoreSize(itemId, payload, options = {}) {
  return storeRequest('/api/admin/store/sizes', {
    ...options,
    method: 'POST',
    body: { ...payload, itemId }
  });
}

export function updateStoreSize(sizeId, payload, options = {}) {
  return storeRequest(`/api/admin/store/sizes/${encodeURIComponent(sizeId)}`, {
    ...options,
    method: 'PUT',
    body: payload
  });
}

export function deleteStoreSize(sizeId, options = {}) {
  return storeRequest(`/api/admin/store/sizes/${encodeURIComponent(sizeId)}`, {
    ...options,
    method: 'DELETE'
  });
}

/** Every cart line of every device, with the item's title (admin only). */
export async function listStoreCarts(options) {
  return extractList(await storeRequest('/api/admin/store/cart', options), 'items');
}

export function deleteStoreCart(id, options = {}) {
  return storeRequest(`/api/admin/store/cart/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE'
  });
}

/** Every order placed from the app, newest first, with its lines (admin only). */
export async function listStoreOrders(options) {
  return extractList(await storeRequest('/api/admin/store/orders', options), 'orders');
}

/** Moves an order along: PLACED, PACKING, PICKED, IN_TRANSIT, DELIVERED or CANCELLED (admin only). */
export function updateStoreOrderStatus(id, status, options = {}) {
  return storeRequest(`/api/admin/store/orders/${encodeURIComponent(id)}/status`, {
    ...options,
    method: 'PATCH',
    body: { status }
  });
}

/** Assigns the courier of an order: a name and a phone number (admin only). */
export function updateStoreOrderCourier(id, courier, options = {}) {
  return storeRequest(`/api/admin/store/orders/${encodeURIComponent(id)}/courier`, {
    ...options,
    method: 'PATCH',
    body: { name: courier?.name ?? '', phone: courier?.phone ?? '' }
  });
}

/** The delivery people (admin only): each has a secret link that opens their own page. */
export async function listStoreCouriers(options) {
  return extractList(await storeRequest('/api/admin/store/couriers', options), 'couriers');
}

export async function createStoreCourier(courier, options = {}) {
  const data = await storeRequest('/api/admin/store/couriers', {
    ...options,
    method: 'POST',
    body: { name: courier?.name ?? '', phone: courier?.phone ?? '' }
  });
  return extractItem(data);
}

export function setStoreCourierActive(id, active, options = {}) {
  return storeRequest(`/api/admin/store/couriers/${encodeURIComponent(id)}`, {
    ...options,
    method: 'PATCH',
    body: { active: Boolean(active) }
  });
}

export function deleteStoreCourier(id, options = {}) {
  return storeRequest(`/api/admin/store/couriers/${encodeURIComponent(id)}`, { ...options, method: 'DELETE' });
}

/** The personal link of a courier: opened on the courier's phone, no password needed. */
export function courierLink(courier) {
  return `${apiBaseUrl()}/api/courier?t=${encodeURIComponent(courier?.token ?? '')}`;
}

/** Every saved delivery address of every device (admin only). */
export async function listStoreAddresses(options) {
  return extractList(await storeRequest('/api/admin/store/addresses', options), 'addresses');
}

export function deleteStoreAddress(id, options = {}) {
  return storeRequest(`/api/admin/store/addresses/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE'
  });
}
