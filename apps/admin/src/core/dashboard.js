// Overview numbers, all derived from the existing endpoints
// (/api/products, /api/admin/orders, /api/admin/users) — there is no dashboard endpoint.

export const ORDER_STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
export const LOW_STOCK_THRESHOLD = 5;
export const SPARKLINE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** yyyy-mm-dd in local time, used to bucket records by day. */
export function dayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Orders that bring money in (cancelled orders do not count as revenue). */
export function isRevenueOrder(order) {
  return order?.status !== 'CANCELLED';
}

export function totalRevenue(orders) {
  return (orders ?? []).filter(isRevenueOrder).reduce((sum, order) => sum + toNumber(order?.totalAmount), 0);
}

/**
 * One value per day for the last `days` days (oldest first), ending today.
 * `valueFor(record)` is added to the record's day; records without a date are skipped.
 */
export function dailySeries(records, { dateKey = 'createdAt', valueFor = () => 1, days = SPARKLINE_DAYS, now = new Date() } = {}) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const buckets = [];
  const index = new Map();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today.getTime() - offset * DAY_MS);
    const key = dayKey(date);
    index.set(key, buckets.length);
    buckets.push({ key, date, value: 0 });
  }
  (records ?? []).forEach((record) => {
    const date = toDate(record?.[dateKey]);
    if (!date) return;
    const position = index.get(dayKey(date));
    if (position !== undefined) buckets[position].value += valueFor(record);
  });
  return buckets;
}

/** Daily sales (revenue) for the sales chart, with a short Arabic day label. */
export function salesByDay(orders, { days = 14, now = new Date() } = {}) {
  return dailySeries((orders ?? []).filter(isRevenueOrder), {
    days,
    now,
    valueFor: (order) => toNumber(order?.totalAmount)
  }).map((bucket) => ({
    key: bucket.key,
    label: bucket.date.toLocaleDateString('ar', { day: 'numeric', month: 'short' }),
    total: Number(bucket.value.toFixed(2))
  }));
}

export function ordersByStatus(orders) {
  const counts = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
  (orders ?? []).forEach((order) => {
    const status = ORDER_STATUSES.includes(order?.status) ? order.status : 'PENDING';
    counts[status] += 1;
  });
  return ORDER_STATUSES.map((status) => ({ status, count: counts[status] }));
}

/** KPI cards: value plus a 7-day sparkline for each. */
export function computeKpis({ products = [], orders = [], users = [] } = {}, { now = new Date() } = {}) {
  const series = (records, valueFor) => dailySeries(records, { now, valueFor }).map((bucket) => bucket.value);
  return {
    products: { value: products.length, trend: series(products) },
    orders: { value: orders.length, trend: series(orders) },
    users: { value: users.length, trend: series(users) },
    revenue: {
      value: Number(totalRevenue(orders).toFixed(2)),
      trend: series(orders.filter(isRevenueOrder), (order) => toNumber(order?.totalAmount))
    }
  };
}

/** Newest orders first (orders without a date go last). */
export function latestOrders(orders, limit = 5) {
  return [...(orders ?? [])]
    .sort((a, b) => (toDate(b?.createdAt)?.getTime() ?? -Infinity) - (toDate(a?.createdAt)?.getTime() ?? -Infinity))
    .slice(0, limit);
}

/** Products at or below the threshold, lowest stock first. */
export function lowStockProducts(products, { threshold = LOW_STOCK_THRESHOLD, limit = 5 } = {}) {
  return (products ?? [])
    .filter((product) => product && toNumber(product.stock) <= threshold)
    .sort((a, b) => toNumber(a.stock) - toNumber(b.stock))
    .slice(0, limit);
}

export function formatCurrency(value) {
  return `${toNumber(value).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;
}
